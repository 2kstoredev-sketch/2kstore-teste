'use strict';
// Leitor do arquivo .FDB do Firebird 3 (ODS 12) sem o Firebird: lê páginas, metadados (tabelas, colunas e formatos) e registros.
// Usado pela migração no navegador (cadastros) e pelo 2K Service (histórico de vendas, que é grande demais para o navegador).
// Use uma CÓPIA do banco feita com o sistema e o serviço do Firebird parados (ou restaurada de um backup).
(function (raiz) {
// No navegador usa o ErroOperacao do sistema (nucleo.js), para o aviso sair com a orientação; no 2K Service, um equivalente.
const ErroLeitor = typeof ErroOperacao !== 'undefined' ? ErroOperacao : class extends Error { constructor(m, como = '') { super(m); this.name = 'ErroOperacao'; this.como = como; this.operacao = true; } };
function fbRle(u8, ini = 0, fim = u8.length) {
 const out = []; let i = ini;
 while (i < fim) {
  const c = u8[i] > 127 ? u8[i] - 256 : u8[i]; i++;
  if (c > 0) { for (let k = 0; k < c && i < fim; k++) out.push(u8[i++]); }
  else if (c < 0) { if (i >= fim) break; const b = u8[i++]; for (let k = 0; k < -c; k++) out.push(b); }
 }
 return Uint8Array.from(out);
}
const fbTexto = u8 => { try { return new TextDecoder('utf-8', {fatal:true}).decode(u8); } catch { return new TextDecoder('windows-1252').decode(u8); } };
const fbNome = (u8, o) => new TextDecoder('latin1').decode(u8.subarray(o, o + 31)).replace(/[ \0]+$/, '');
class LeitorFdb {
 // tabelas: quais tabelas ler (as outras são puladas para economizar memória); exigir: tabela que prova que é o banco certo.
 constructor(arquivo, aoProgresso = () => {}, {tabelas = [], exigir = 'PRODUTO'} = {}) { this.arq = arquivo; this.prog = aoProgresso; this.alvos = tabelas; this.exigir = exigir; }
 async abrir() {
  const cab = new DataView(await this.arq.slice(0, 1024).arrayBuffer());
  if (cab.getUint8(0) !== 1) throw new ErroLeitor('Este arquivo não é um banco do Firebird (.FDB).', 'Escolha o arquivo do banco do KStore, por exemplo SRVDR.FDB.');
  this.ps = cab.getUint16(16, true); this.ods = cab.getUint16(18, true) & 0x7fff;
  if (this.ods >= 13) throw new ErroLeitor(`Este banco é do Firebird 4 ou mais novo (ODS ${this.ods}).`, 'A leitura direta atende o banco do KStore (Firebird 3). Exporte os cadastros em planilha e use a importação por planilha.');
  if (this.ods < 12) throw new ErroLeitor(`Este banco é de uma versão antiga do Firebird (ODS ${this.ods}).`, 'Atualize o banco para o Firebird 3 (backup e restore com o gbak) ou exporte em planilha.');
  this.maxrec = Math.floor((this.ps - 28) / 17);
  this.linhas = new Map(); this.porRel = new Map(); this.recno = new Map(); this.antigas = new Set();
  await this._varrer(new Set([5, 6, 8]));
  this._meta();
  const alvo = new Set(this.alvos.map(t => this.ids[t]).filter(x => x !== undefined));
  if (this.exigir && this.ids[this.exigir] === undefined) throw new ErroLeitor('Este banco não tem a tabela PRODUTO: não parece ser do KStore.', 'Confira se escolheu o banco certo.');
  await this._varrer(alvo);
  return this;
 }
 // Lê o arquivo em blocos e guarda só as páginas de dados das tabelas pedidas (aguenta banco grande, com histórico de vendas).
 async _varrer(rels) {
  const bloco = this.ps * 2048, total = this.arq.size;
  for (let ini = 0; ini < total; ini += bloco) {
   const u8 = new Uint8Array(await this.arq.slice(ini, Math.min(total, ini + bloco)).arrayBuffer()), dv = new DataView(u8.buffer);
   for (let p = 0; p + this.ps <= u8.length; p += this.ps) {
    if (u8[p] !== 5) continue;
    const rel = dv.getUint16(p + 20, true); if (!rels.has(rel)) continue;
    const pn = (ini + p) / this.ps, seq = dv.getUint32(p + 16, true), cnt = dv.getUint16(p + 22, true), pag = u8.slice(p, p + this.ps), pdv = new DataView(pag.buffer);
    for (let k = 0; k < cnt; k++) {
     const off = pdv.getUint16(24 + 4 * k, true), ln = pdv.getUint16(26 + 4 * k, true); if (!off || !ln) continue;
     const r = pag.subarray(off, off + ln), chave = pn + ':' + k;
     this.linhas.set(chave, r); if (!this.porRel.has(rel)) { this.porRel.set(rel, []); this.recno.set(rel, new Map()); }
     this.porRel.get(rel).push(chave); this.recno.get(rel).set(seq * this.maxrec + k, chave);
     const rv = new DataView(r.buffer, r.byteOffset, r.byteLength), fl = rv.getUint16(10, true);
     if (!(fl & (16 | 4))) { const bp = rv.getUint32(4, true); if (bp) this.antigas.add(bp + ':' + rv.getUint16(8, true)); }
    }
   }
   this.prog(Math.min(1, (ini + bloco) / total));
  }
 }
 _corpo(r, fl) {
  const rv = new DataView(r.buffer, r.byteOffset, r.byteLength);
  if (!(fl & 8)) return [r.subarray(fl & 2048 ? 16 : 13)];
  const partes = [r.subarray(22)]; let fp = rv.getUint32(16, true), fln = rv.getUint16(20, true);
  for (let n = 0; n < 200; n++) {
   const f = this.linhas.get(fp + ':' + fln); if (!f) break;
   const fv = new DataView(f.buffer, f.byteOffset, f.byteLength), ffl = fv.getUint16(10, true);
   if (ffl & 8) { partes.push(f.subarray(22)); fp = fv.getUint32(16, true); fln = fv.getUint16(20, true); } else { partes.push(f.subarray(ffl & 2048 ? 16 : 13)); break; }
  }
  return partes;
 }
 *registros(rel) {
  for (const ch of this.porRel.get(rel) ?? []) {
   if (this.antigas.has(ch)) continue; // versão anterior de um registro já alterado
   const r = this.linhas.get(ch), fl = new DataView(r.buffer, r.byteOffset, r.byteLength).getUint16(10, true);
   if (fl & (1 | 4 | 16 | 32 | 64)) continue;
   const partes = this._corpo(r, fl), tot = partes.reduce((s, x) => s + x.length, 0), junto = new Uint8Array(tot); let o = 0; for (const x of partes) { junto.set(x, o); o += x.length; }
   yield [r[12], fbRle(junto)];
  }
 }
 blob(rel, bid) {
  const bv = new DataView(bid.buffer, bid.byteOffset, 8), num = bv.getUint8(3) * 2 ** 32 + bv.getUint32(4, true), ch = this.recno.get(rel)?.get(num), r = ch && this.linhas.get(ch);
  if (!r || r[12] !== 0) return new Uint8Array(0); // blobs grandes (nível 1+) não são necessários para os cadastros
  const corpo = r.subarray(28), rv = new DataView(r.buffer, r.byteOffset, r.byteLength);
  if (rv.getUint16(10, true) & 2) return corpo;
  const out = []; let i = 0; const cv = new DataView(corpo.buffer, corpo.byteOffset, corpo.byteLength);
  while (i + 2 <= corpo.length) { const n = cv.getUint16(i, true); out.push(corpo.subarray(i + 2, i + 2 + n)); i += 2 + n; }
  const tot = out.reduce((s, x) => s + x.length, 0), u = new Uint8Array(tot); let o = 0; for (const x of out) { u.set(x, o); o += x.length; } return u;
 }
 _meta() {
  this.rels = {}; this.ids = {};
  for (const [, d] of this.registros(6)) { if (d.length < 73) continue; const id = new DataView(d.buffer).getInt16(32, true), n = fbNome(d, 42); this.rels[id] = n; this.ids[n] = id; }
  this.cols = {};
  for (const [, d] of this.registros(5)) { if (d.length < 308) continue; const t = fbNome(d, 35); (this.cols[t] ??= {})[new DataView(d.buffer).getInt16(306, true)] = fbNome(d, 4); }
  this.formatos = {};
  for (const [, d] of this.registros(8)) {
   if (d.length < 16) continue;
   const dv = new DataView(d.buffer), relid = dv.getInt16(4, true), fmt = dv.getInt16(6, true), b = this.blob(8, d.subarray(8, 16)); if (b.length < 2) continue;
   const bv = new DataView(b.buffer, b.byteOffset, b.byteLength), n = bv.getUint16(0, true), ds = [];
   for (let i = 0; i < n && 14 + 12 * i <= b.length; i++) { const o = 2 + 12 * i; ds.push({dt:bv.getUint8(o), esc:bv.getInt8(o + 1), ln:bv.getUint16(o + 2, true), sub:bv.getInt16(o + 4, true), off:bv.getUint32(o + 8, true)}); }
   (this.formatos[relid] ??= {})[fmt] = ds;
  }
 }
 // Lê todas as linhas de uma tabela como objetos {COLUNA: valor}.
 tabela(nome, colunas = null) { return [...this.linhasDe(nome, colunas)]; }
 // Uma linha por vez, decodificando só as colunas pedidas: tabelas de histórico (centenas de milhares de linhas) sem estourar a memória.
 *linhasDe(nome, colunas = null) {
  const rid = this.ids[nome]; if (rid === undefined) return;
  const nomes = this.cols[nome] ?? {}, epoca = Date.UTC(1858, 10, 17), quer = colunas ? new Set(colunas) : null;
  for (const [fmt, d] of this.registros(rid)) {
   const ds = this.formatos[rid]?.[fmt]; if (!ds) continue;
   const dv = new DataView(d.buffer, d.byteOffset, d.byteLength), reg = {};
   ds.forEach((f, fid) => {
    const col = nomes[fid]; if (!col || !f.dt || (quer && !quer.has(col))) return;
    if ((fid >> 3) >= d.length || (d[fid >> 3] >> (fid & 7)) & 1) { reg[col] = null; return; }
    const o = f.off; let v = null;
    try {
     switch (f.dt) {
      case 3: v = fbTexto(d.subarray(o + 2, o + 2 + dv.getUint16(o, true))); break;
      case 1: v = fbTexto(d.subarray(o, o + f.ln)).replace(/\s+$/, ''); break;
      case 8: v = dv.getInt16(o, true) * 10 ** f.esc; break;
      case 9: v = dv.getInt32(o, true) * 10 ** f.esc; break;
      case 19: v = Number(dv.getBigInt64(o, true)) * 10 ** f.esc; break;
      case 12: v = dv.getFloat64(o, true); break;
      case 11: v = dv.getFloat32(o, true); break;
      case 21: v = d[o] !== 0; break;
      case 14: v = new Date(epoca + dv.getInt32(o, true) * 864e5).toISOString().slice(0, 10); break;
      case 15: { const sg = Math.floor(dv.getUint32(o, true) / 10000); v = [sg / 3600 | 0, (sg % 3600) / 60 | 0, sg % 60].map(x => String(x).padStart(2, '0')).join(':'); break; }
      case 16: v = new Date(epoca + dv.getInt32(o, true) * 864e5 + dv.getUint32(o + 4, true) / 10).toISOString().slice(0, 19).replace('T', ' '); break;
      case 17: v = f.sub === 1 ? fbTexto(this.blob(rid, d.subarray(o, o + 8))) : null; break;
     }
     if (typeof v === 'number' && f.esc < 0) v = Math.round(v * 10 ** -f.esc) / 10 ** -f.esc;
    } catch { v = null; }
    reg[col] = v;
   });
   yield reg;
  }
 }
 // Libera as páginas de uma tabela já lida.
 soltar(nome) { const rid = this.ids[nome]; for (const ch of this.porRel.get(rid) ?? []) this.linhas.delete(ch); this.porRel.delete(rid); this.recno.delete(rid); }
}

const api = {LeitorFdb, fbRle, fbTexto, fbNome};
if (typeof module !== 'undefined' && module.exports) module.exports = api; else Object.assign(raiz, api);
})(typeof globalThis !== 'undefined' ? globalThis : this);
