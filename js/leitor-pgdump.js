'use strict';
// Leitor de backup do PostgreSQL (pg_dump em tar, solto ou dentro de .zip, e no formato custom), sem precisar do PostgreSQL.
// Usado pela migração no navegador e pelo 2K Service (histórico de vendas).
(function (raiz) {
// No navegador usa o ErroOperacao do sistema (nucleo.js), para o aviso sair com a orientação; no 2K Service, um equivalente.
const ErroLeitor = typeof ErroOperacao !== 'undefined' ? ErroOperacao : class extends Error { constructor(m, como = '') { super(m); this.name = 'ErroOperacao'; this.como = como; this.operacao = true; } };
const fbTexto = raiz.fbTexto || (typeof require !== 'undefined' ? require('./leitor-fdb.js').fbTexto : null);
class PgFalta extends Error {} // o buffer acabou antes do fim da estrutura: ler mais e tentar de novo
const pgTd = new TextDecoder('latin1');

// Cabeçalho + índice (TOC) do pg_dump. Serve para os dois formatos: no tar ele é o membro toc.dat; no custom, o começo do arquivo.
function pgIndice(u8) {
 let p = 0;
 const ruim = () => new ErroLeitor('Backup do PostgreSQL danificado.', 'O arquivo foi alterado na cópia (por exemplo, aberto e salvo como texto ou baixado como .sql). Gere o backup de novo e envie compactado em .zip.');
 const precisa = n => { if (p + n > u8.length) throw new PgFalta(); };
 precisa(11);
 if (pgTd.decode(u8.subarray(0, 5)) !== 'PGDMP') throw new ErroLeitor('Este arquivo não é um backup do PostgreSQL (pg_dump).', 'Escolha o .backup (ou o .zip) gerado pelo RP Food.');
 const ver = u8[5] * 10000 + u8[6] * 100 + u8[7], tamInt = u8[8], tamOff = u8[9], formato = u8[10]; p = 11;
 if (ver < 11000 || ver > 11900 || ![4, 8].includes(tamInt) || tamOff < 4 || tamOff > 8 || ![1, 3].includes(formato)) throw ruim();
 const int = () => { precisa(1 + tamInt); const neg = u8[p++]; let v = 0, m = 1; for (let i = 0; i < tamInt; i++) { v += u8[p++] * m; m *= 256; } return neg ? -v : v; };
 const str = () => { const n = int(); if (n < 0) return null; if (n > 1 << 28) throw ruim(); precisa(n); const s = new TextDecoder().decode(u8.subarray(p, p + n)); p += n; return s; };
 let compressao;
 if (ver >= 11500) { precisa(1); compressao = u8[p++]; } // 0 nenhuma, 1 gzip, 2 lz4, 3 zstd
 else compressao = int() !== 0 ? 1 : 0;
 const quando = Array.from({length:7}, int); // seg, min, hora, dia, mês (0-11), ano-1900, horário de verão
 if (quando[0] > 61 || quando[1] > 59 || quando[2] > 23 || quando[3] < 1 || quando[3] > 31 || quando[4] > 11 || quando[5] < 70 || quando[5] > 300) throw ruim();
 const banco = str(); str(); str();
 const total = int(), entradas = []; if (total < 1 || total > 5e6) throw ruim();
 for (let i = 0; i < total; i++) {
  const e = {id:int()}; if (e.id < 1) throw ruim(); int(); str(); str();
  e.tag = str(); e.desc = str(); int(); e.defn = str(); str(); e.copia = str(); e.esquema = str(); str();
  if (ver >= 11400) str();
  if (ver >= 11600) int();
  str(); str(); // dono, withOids
  while (str() !== null); // dependências
  if (formato === 3) e.arquivo = str();
  else { precisa(1 + tamOff); e.posFlag = u8[p]; let v = 0, m = 1; for (let k = 1; k <= tamOff; k++) { v += u8[p + k] * m; m *= 256; } e.pos = v; p += 1 + tamOff; }
  entradas.push(e);
 }
 const enc = (entradas.find(e => e.desc === 'ENCODING')?.defn ?? '').match(/'([^']+)'/)?.[1] ?? 'UTF8';
 return {ver, tamInt, tamOff, formato, compressao, banco, entradas, enc, fim:p};
}
// Linhas do COPY em texto: tabulação entre colunas, \N = nulo, escapes com barra invertida.
function pgCopy(texto, colunas) {
 const des = c => c.replace(/\\(?:([0-7]{1,3})|x([0-9a-fA-F]{1,2})|(.))/g, (m, o, x, c1) => o ? String.fromCharCode(parseInt(o, 8)) : x ? String.fromCharCode(parseInt(x, 16)) : ({b:'\b', f:'\f', n:'\n', r:'\r', t:'\t', v:'\v'}[c1] ?? c1));
 const linhas = [];
 for (const l of texto.split('\n')) {
  if (!l || l === '\\.') continue;
  const v = l.split('\t'), o = {};
  for (let i = 0; i < colunas.length; i++) { const c = v[i]; o[colunas[i]] = c === undefined || c === '\\N' ? null : c.includes('\\') ? des(c) : c; }
  linhas.push(o);
 }
 return linhas;
}
const pgColunas = copia => (copia?.match(/\(([^)]*)\)\s+FROM/i)?.[1] ?? '').split(',').map(s => s.trim().replace(/^"|"$/g, '')).filter(Boolean);
const pgJunta = partes => { const n = partes.reduce((s, x) => s + x.length, 0), u = new Uint8Array(n); let o = 0; for (const x of partes) { u.set(x, o); o += x.length; } return u; };
const pgInflar = async (u8, tipo) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream(tipo))).arrayBuffer());

class LeitorPgDump {
 constructor(arq, progresso = () => {}, tabelas = null) { this.arq = arq; this.prog = progresso; this.alvos = tabelas ?? raiz.RP_TABELAS ?? []; this.brutos = {}; this.cache = {}; }
 async bytes(ini, fim) { return new Uint8Array(await this.arq.slice(ini, fim).arrayBuffer()); }
 async abrir() {
  if (typeof DecompressionStream === 'undefined') throw new ErroLeitor('Este navegador não abre backups compactados.', 'Use o Chrome ou o Edge atualizados.');
  const ini = await this.bytes(0, 512);
  if (ini[0] === 0x50 && ini[1] === 0x4b) await this.doZip();
  else if (pgTd.decode(ini.subarray(0, 5)) === 'PGDMP') await this.doCustom();
  else if (pgTd.decode(ini.subarray(257, 262)) === 'ustar') await this.doTar(this.arq.stream(), this.arq.size);
  else throw new ErroLeitor('Este arquivo não é um backup do RP Food.', 'Escolha o arquivo .backup ou o .zip com o backup (ex.: BKP_12_01_2026_13_10.zip).');
  this.prog(1); return this;
 }
 // O RP guarda o backup (.backup em tar) dentro de um .zip junto com os XML de configuração.
 async doZip() {
  const tam = this.arq.size, fimU8 = await this.bytes(Math.max(0, tam - 65557), tam), fv = new DataView(fimU8.buffer);
  let eocd = -1; for (let i = fimU8.length - 22; i >= 0; i--) if (fv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new ErroLeitor('O .zip está incompleto ou danificado.', 'Envie o arquivo de novo.');
  const qtd = fv.getUint16(eocd + 10, true), cdTam = fv.getUint32(eocd + 12, true), cdIni = fv.getUint32(eocd + 16, true);
  const cd = await this.bytes(cdIni, cdIni + cdTam), v = new DataView(cd.buffer), itens = [];
  for (let i = 0, p = 0; i < qtd && p + 46 <= cd.length; i++) {
   const ln = v.getUint16(p + 28, true), le = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true);
   itens.push({nome:new TextDecoder().decode(cd.subarray(p + 46, p + 46 + ln)), metodo:v.getUint16(p + 10, true), comp:v.getUint32(p + 20, true), real:v.getUint32(p + 24, true), local:v.getUint32(p + 42, true)});
   p += 46 + ln + le + lc;
  }
  const it = itens.filter(x => /\.(backup|bkp|dump|tar|sql)$/i.test(x.nome)).sort((a, b) => b.real - a.real)[0];
  if (!it) throw new ErroLeitor('Não achei o backup do banco dentro do .zip.', 'O .zip do RP Food traz um arquivo .backup; confira se é o backup certo.');
  const lh = await this.bytes(it.local, it.local + 30), lv = new DataView(lh.buffer), dados = it.local + 30 + lv.getUint16(26, true) + lv.getUint16(28, true);
  let fluxo = this.arq.slice(dados, dados + it.comp).stream();
  if (it.metodo === 8) fluxo = fluxo.pipeThrough(new DecompressionStream('deflate-raw'));
  else if (it.metodo !== 0) throw new ErroLeitor('Compactação do .zip não suportada.', 'Compacte de novo com o "Enviar para › Pasta compactada" do Windows.');
  const cab = await fluxo.tee(); // espia o começo para saber se é tar ou custom
  const r = cab[0].getReader(); const {value} = await r.read(); r.cancel().catch(() => {});
  if (value && pgTd.decode(value.subarray(0, 5)) === 'PGDMP') {
   cab[1].cancel().catch(() => {});
   this.arq = new Blob([await new Response(this.arq.slice(dados, dados + it.comp).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()]);
   return this.doCustom();
  }
  return this.doTar(cab[1], it.real);
 }
 // tar: toc.dat vem primeiro; com ele sabemos quais NNNN.dat interessam e paramos de ler assim que todos chegam.
 async doTar(fluxo, total) {
  const r = fluxo.getReader(); let buf = new Uint8Array(0), lidos = 0, membro = null, quer = null, faltam = 0;
  const pega = async n => { while (buf.length < n) { const {value, done} = await r.read(); if (done) return false; lidos += value.length; this.prog(Math.min(0.95, lidos / total)); buf = buf.length ? pgJunta([buf, value]) : value; } return true; };
  try {
   for (;;) {
    if (!await pega(512)) break;
    const h = buf.subarray(0, 512); if (h.every(b => b === 0)) break;
    const nome = pgTd.decode(h.subarray(0, 100)).replace(/\0.*$/s, ''), tam = parseInt(pgTd.decode(h.subarray(124, 136)).replace(/\0.*$/s, '').trim() || '0', 8);
    buf = buf.subarray(512);
    const guardar = nome === 'toc.dat' || (quer && quer.has(nome)), partes = []; let resta = tam;
    while (resta > 0) {
     if (!buf.length && !await pega(1)) throw new ErroLeitor('O backup está incompleto (cortado no meio).', 'Envie o arquivo de novo, de preferência compactado em .zip.');
     const n = Math.min(resta, buf.length); if (guardar) partes.push(buf.slice(0, n)); buf = buf.subarray(n); resta -= n;
    }
    const pad = (512 - tam % 512) % 512; if (pad) { await pega(pad); buf = buf.subarray(pad); }
    if (nome === 'toc.dat') {
     this.idx = pgIndice(pgJunta(partes)); quer = new Set();
     for (const e of this.dados()) quer.add(e.arquivo);
     faltam = quer.size; membro = 1;
    } else if (guardar) { this.brutos[nome] = pgJunta(partes); if (--faltam <= 0) break; }
   }
  } finally { r.cancel().catch(() => {}); }
  if (!membro) throw new ErroLeitor('Backup sem índice (toc.dat).', 'O arquivo não parece um backup do RP Food. Gere de novo pelo RP e envie o .zip.');
  for (const e of this.dados()) e.bytes = this.brutos[e.arquivo] ?? null;
 }
 // custom (pg_dump -Fc / pgAdmin): índice no começo e blocos de dados em seguida, normalmente compactados (zlib).
 async doCustom() {
  let n = 1 << 20;
  for (;;) { try { this.idx = pgIndice(await this.bytes(0, n)); break; } catch (e) { if (!(e instanceof PgFalta) || n >= this.arq.size) throw e instanceof PgFalta ? new ErroLeitor('O backup está incompleto (cortado no meio).', 'Envie o arquivo de novo, de preferência compactado em .zip.') : e; n *= 4; } }
  const {tamInt, compressao} = this.idx;
  if (compressao > 1) throw new ErroLeitor('Backup compactado com LZ4/ZSTD.', 'Gere o backup com a compactação padrão (gzip) ou pelo próprio RP Food.');
  const quer = new Map(this.dados().map(e => [e.id, e]));
  const lerBloco = async pos => { // devolve {id, bytes, fim}
   let jan = await this.bytes(pos, pos + (1 << 22)), jIni = pos, p = pos;
   const garante = async k => { if (p - jIni + k > jan.length) { jan = await this.bytes(p, p + Math.max(k, 1 << 22)); jIni = p; } if (p - jIni + k > jan.length) throw new ErroLeitor('O backup está incompleto (cortado no meio).', 'Envie o arquivo de novo, de preferência compactado em .zip.'); };
   const int = async () => { await garante(1 + tamInt); const o = p - jIni, neg = jan[o]; let v = 0, m = 1; for (let i = 1; i <= tamInt; i++) { v += jan[o + i] * m; m *= 256; } p += 1 + tamInt; return neg ? -v : v; };
   await garante(1); const tipo = jan[p - jIni]; p++;
   const id = await int(), e = quer.get(id), partes = [];
   const pedacos = async () => { for (;;) { const k = await int(); if (k <= 0) break; if (e) { await garante(k); partes.push(jan.slice(p - jIni, p - jIni + k)); } p += k; } };
   if (tipo === 1) await pedacos();
   else if (tipo === 3) for (;;) { const oid = await int(); if (!oid) break; await pedacos(); }
   else throw new ErroLeitor('Backup do PostgreSQL danificado.', 'O arquivo pode ter sido corrompido na cópia. Gere de novo e envie compactado (.zip).');
   return {id, e, bytes:partes.length ? pgJunta(partes) : null, fim:p};
  };
  const comPos = this.dados().every(e => e.posFlag === 2);
  if (comPos) { let i = 0; for (const e of this.dados()) { const b = await lerBloco(e.pos); e.bytes = b.bytes ?? new Uint8Array(0); this.prog(++i / quer.size * 0.95); } }
  else {
   let pos = this.idx.fim, faltam = quer.size;
   while (faltam > 0 && pos < this.arq.size) { const b = await lerBloco(pos); if (b.e) { b.e.bytes = b.bytes ?? new Uint8Array(0); faltam--; } pos = b.fim; this.prog(Math.min(0.95, pos / this.arq.size)); }
  }
  if (compressao === 1) for (const e of this.dados()) if (e.bytes?.length) {
   try { e.bytes = await pgInflar(e.bytes, 'deflate'); } catch { throw new ErroLeitor('Backup do PostgreSQL danificado (dados não descompactam).', 'O arquivo pode ter sido corrompido na cópia (ex.: salvo como texto). Gere de novo e envie compactado (.zip).'); }
  }
 }
 dados() { return this.idx.entradas.filter(e => e.desc === 'TABLE DATA' && this.alvos.includes(e.tag)); }
 tem(nome) { return this.idx.entradas.some(e => e.desc === 'TABLE' && e.tag === nome); }
 tabela(nome) {
  if (this.cache[nome]) return this.cache[nome];
  const e = this.idx.entradas.find(x => x.desc === 'TABLE DATA' && x.tag === nome);
  if (!e?.bytes) return (this.cache[nome] = []);
  let txt; if (/UTF8|UNICODE/i.test(this.idx.enc)) txt = fbTexto(e.bytes); else txt = new TextDecoder('windows-1252').decode(e.bytes);
  return (this.cache[nome] = pgCopy(txt, pgColunas(e.copia)));
 }
}

const api = {LeitorPgDump, PgFalta, pgIndice, pgCopy, pgColunas};
if (typeof module !== 'undefined' && module.exports) module.exports = api; else Object.assign(raiz, api);
})(typeof globalThis !== 'undefined' ? globalThis : this);
