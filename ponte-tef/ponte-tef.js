'use strict';
// Ponte TEF: liga a 2kStore (navegador) ao Gerenciador Padrão TEF instalado NESTE computador (SiTef Client da Fiserv, CTFClient/Auttar, PayGo...).
// Fala o protocolo de arquivos do TEF Discado/Gerenciador Padrão: grava IntPos.001 na pasta de requisição e lê IntPos.STS / IntPos.001 na pasta de resposta.
// Sem dependências: só precisa do Node.js 16 ou mais novo.   Uso:  node ponte-tef.js
const http = require('http'), fs = require('fs'), path = require('path');
const arq = path.join(__dirname, 'ponte-tef.json');
const MODOS = {sitef:{req:'C:\\Cliente\\Req', resp:'C:\\Cliente\\Resp'}, ctef:{req:'C:\\TEF_DIAL\\req', resp:'C:\\TEF_DIAL\\resp'}};
const padrao = {porta:3737, token:'', modo:'sitef', pastaReq:'', pastaResp:'', empresa:'', tempoAckMs:15000, tempoRespMs:240000, moeda:'0', camposExtras:{}};
const lido = fs.existsSync(process.env.TEF_CFG || arq) ? JSON.parse(fs.readFileSync(process.env.TEF_CFG || arq, 'utf8')) : {};
const cfg = {...padrao, ...lido, ...(process.env.TEF_PORTA ? {porta:Number(process.env.TEF_PORTA)} : {}), ...(process.env.TEF_REQ ? {pastaReq:process.env.TEF_REQ} : {}), ...(process.env.TEF_RESP ? {pastaResp:process.env.TEF_RESP} : {})};
const PASTAS = {req:cfg.pastaReq || (MODOS[cfg.modo] || MODOS.sitef).req, resp:cfg.pastaResp || (MODOS[cfg.modo] || MODOS.sitef).resp};
const arqPend = path.join(process.env.TEF_DADOS || __dirname, 'tef-pendentes.json');
const dorme = ms => new Promise(r => setTimeout(r, ms));
const f = (id, v) => `${id} = ${String(v).replace(/[\r\n]+/g, ' ')}\r\n`;

// ---------- arquivos do protocolo ----------
function ler(nome) { const p = path.join(PASTAS.resp, nome); try { return fs.readFileSync(p, 'latin1'); } catch { return null; } }
function apagar(nome) { try { fs.unlinkSync(path.join(PASTAS.resp, nome)); } catch { /* já não existe */ } }
function interpretar(texto) {
 const campos = {}, linhas = [];
 for (const ln of String(texto).split(/\r?\n/)) {
  const m = /^\s*(\d{3}-\d{3})\s*=\s*(.*?)\s*$/.exec(ln); if (!m) continue;
  (campos[m[1]] ??= []).push(m[2].replace(/^"(.*)"$/s, '$1'));
 }
 for (const k of Object.keys(campos).filter(k => k.startsWith('029-') && k !== '029-000').sort()) linhas.push(campos[k][0]);
 return {campos, linhas, v:id => campos[id]?.[0] ?? ''};
}
async function esperar(nome, ms) {
 const fim = Date.now() + ms;
 while (Date.now() < fim) { const t = ler(nome); if (t !== null && t.trim() !== '') { await dorme(150); return ler(nome) ?? t; } await dorme(200); }
 return null;
}
let fila = Promise.resolve(), emCurso = '';
const serializar = (nome, fn) => { const p = fila.then(async () => { emCurso = nome; try { return await fn(); } finally { emCurso = ''; } }); fila = p.catch(() => {}); return p; };
// Uma troca completa: P1 grava o pedido; P2 espera o IntPos.STS (gerenciador recebeu); P4 espera a resposta quando a operação devolve dados.
async function trocar(cabecalho, campos, {resposta = true} = {}) {
 fs.mkdirSync(PASTAS.req, {recursive:true});
 apagar('IntPos.STS'); if (resposta) apagar('IntPos.001');
 const corpo = f('000-000', cabecalho) + campos.map(([i, v]) => f(i, v)).join('') + f('999-999', 0), tmp = path.join(PASTAS.req, 'IntPos.tmp'), fin = path.join(PASTAS.req, 'IntPos.001');
 try { fs.writeFileSync(tmp, corpo, 'latin1'); fs.renameSync(tmp, fin); } catch (e) { throw new Error(`Não consegui gravar em ${PASTAS.req} (${e.code || e.message}). O gerenciador TEF está instalado e a pasta existe?`); }
 const sts = await esperar('IntPos.STS', cfg.tempoAckMs);
 if (sts === null) { try { fs.unlinkSync(fin); } catch {} throw new Error('O gerenciador TEF não respondeu. Ele está aberto (SiTef Client / CTFClient) e a pasta de resposta ' + PASTAS.resp + ' está certa?'); }
 const ack = interpretar(sts); apagar('IntPos.STS');
 if (ack.v('009-000') && ack.v('009-000') !== '0') throw new Error('O gerenciador recusou o pedido: ' + (ack.v('030-000') || 'status ' + ack.v('009-000')));
 if (!resposta) return {ack};
 const txt = await esperar('IntPos.001', cfg.tempoRespMs); if (txt === null) throw new Error('A transação ficou sem resposta do gerenciador TEF (tempo esgotado).');
 apagar('IntPos.001'); return {ack, r:interpretar(txt)};
}
// ---------- pendências (transação aprovada ainda não confirmada/desfeita) ----------
const pend = (() => { try { return JSON.parse(fs.readFileSync(arqPend, 'utf8')); } catch { return {}; } })();
const salvarPend = () => { try { fs.writeFileSync(arqPend, JSON.stringify(pend, null, 1)); } catch { /* sem disco */ } };
const resumo = (id, r, valor, tipo) => ({id, status:r.v('009-000') || '0', rede:r.v('010-000'), tipoCartao:r.v('011-000'), nsu:r.v('012-000'), autorizacao:r.v('013-000'), data:r.v('022-000'), hora:r.v('023-000'), finalizacao:r.v('027-000'), bandeira:r.v('040-000'), mensagem:r.v('030-000'), valor, tipo, comprovante:r.linhas});
const doc = b => String(b.cupom || b.id || Date.now()).replace(/\D/g, '').slice(-9) || String(Date.now()).slice(-9);
const camposBase = b => [['001-000', String(b.id || Date.now()).slice(-12)], ['002-000', doc(b)], ...(cfg.empresa ? [['716-000', cfg.empresa]] : []), ...Object.entries(cfg.camposExtras || {})];
const aprovada = r => !r.v('009-000') || r.v('009-000') === '0';

const acoes = {
 async ativo() { const {r} = await serializar('ATV', () => trocar('ATV', [['001-000', Date.now() % 1e9]])); return {ok:aprovada(r), ativo:aprovada(r), mensagem:r.v('030-000')}; },
 async pagar(b) {
  const valor = Math.round(Number(b.valor)); if (!(valor > 0)) throw new Error('Valor inválido.');
  const id = String(b.id || Date.now());
  const {r} = await serializar('CRT', () => trocar('CRT', [...camposBase({...b, id}), ['003-000', valor], ['004-000', cfg.moeda]]));
  const x = resumo(id, r, valor, b.tipo || '');
  if (!aprovada(r)) return {ok:false, negada:true, erro:r.v('030-000') || 'Transação não aprovada (status ' + x.status + ').', ...x};
  pend[id] = {...x, em:new Date().toISOString()}; salvarPend(); return {ok:true, ...x};
 },
 async confirmar(b) { const p = pend[b.id]; if (!p) return {ok:true, jaResolvida:true};
  await serializar('CNF', () => trocar('CNF', [['001-000', p.id], ['002-000', doc({id:p.id})], ['010-000', p.rede], ['012-000', p.nsu], ['027-000', p.finalizacao]], {resposta:false}));
  delete pend[b.id]; salvarPend(); return {ok:true}; },
 async desfazer(b) { const p = pend[b.id]; if (!p) return {ok:true, jaResolvida:true};
  await serializar('NCN', () => trocar('NCN', [['001-000', p.id], ['002-000', doc({id:p.id})], ['010-000', p.rede], ['012-000', p.nsu], ['027-000', p.finalizacao]], {resposta:false}));
  delete pend[b.id]; salvarPend(); return {ok:true}; },
 async cancelar(b) { // estorno de venda já concluída (CNC): o gerenciador pede a senha do supervisor e os dados do comprovante
  const valor = Math.round(Number(b.valor)); const id = 'C' + Date.now();
  const {r} = await serializar('CNC', () => trocar('CNC', [...camposBase({...b, id}), ['003-000', valor], ['004-000', cfg.moeda], ...(b.nsu ? [['012-000', b.nsu]] : []), ...(b.data ? [['022-000', String(b.data).replace(/\D/g, '')]] : [])]));
  const x = resumo(id, r, valor, 'cancelamento'); if (!aprovada(r)) return {ok:false, erro:r.v('030-000') || 'Cancelamento não aprovado.', ...x};
  pend[id] = {...x, em:new Date().toISOString()}; salvarPend(); return {ok:true, ...x}; },
 async adm() { const {r} = await serializar('ADM', () => trocar('ADM', [['001-000', Date.now() % 1e9]])); return {ok:aprovada(r), comprovante:r.linhas, mensagem:r.v('030-000')}; },
 async pendentes() { return {ok:true, pendentes:Object.values(pend)}; }
};
// Mercado Pago Point: "modo":"mppoint" no ponte-tef.json, com "mp":{"accessToken":"APP_USR-...","terminalId":"NEWLAND_N950__N950NCB..."}.
const {criarAcoesMp} = require('./mppoint');
const acoesAtivas = cfg.modo === 'mppoint' ? criarAcoesMp(cfg, pend, salvarPend) : acoes;
const cabecalhos = {'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'content-type, x-token', 'Access-Control-Allow-Methods':'POST, GET, OPTIONS', 'Access-Control-Allow-Private-Network':'true'};
const responde = (res, st, obj) => { res.writeHead(st, {...cabecalhos, 'Content-Type':'application/json; charset=utf-8'}); res.end(JSON.stringify(obj)); };
const servidor = http.createServer((req, res) => {
 if (req.method === 'OPTIONS') { res.writeHead(204, cabecalhos); return res.end(); }
 if (req.method === 'GET') return responde(res, 200, {ok:true, ponte:'2kstore-tef', versao:'1.1', modo:cfg.modo, ...(cfg.modo === 'mppoint' ? {maquininha:(cfg.mp || {}).terminalId || ''} : {pastaReq:PASTAS.req, pastaResp:PASTAS.resp}), ocupada:emCurso, pendentes:Object.keys(pend).length});
 if (cfg.token && req.headers['x-token'] !== cfg.token) return responde(res, 401, {ok:false, erro:'Token da ponte TEF incorreto.'});
 let corpo = ''; req.on('data', d => { corpo += d; if (corpo.length > 1e6) req.destroy(); });
 req.on('end', async () => {
  try { const b = JSON.parse(corpo || '{}'), fn = acoesAtivas[b.acao]; if (!fn) return responde(res, 400, {ok:false, erro:'Ação desconhecida: ' + b.acao}); responde(res, 200, await fn(b)); }
  catch (e) { responde(res, 200, {ok:false, erro:e.message}); }
 });
});
if (require.main === module) servidor.listen(cfg.porta, '127.0.0.1', () => console.log(`Ponte TEF ouvindo em http://127.0.0.1:${cfg.porta}  (` + (cfg.modo === 'mppoint' ? `Mercado Pago Point ${(cfg.mp || {}).terminalId || '(sem maquininha)'}` : `${cfg.modo}: req ${PASTAS.req} · resp ${PASTAS.resp}`) + ')'));
module.exports = {servidor, interpretar};
