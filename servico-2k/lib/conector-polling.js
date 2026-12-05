'use strict';
// Conector para plataformas com o mesmo ciclo: pegar token (OAuth) → buscar eventos (polling) → confirmar recebimento (ack)
// → buscar o pedido → agir (confirmar, preparar, despachar, cancelar). iFood e Open Delivery (99Food, Keeta…) usam este ciclo;
// cada um só informa os caminhos e como traduzir o pedido (perfil).
const {pedir} = require('./http');
const log = require('./log');
function criar(perfil, canal, cfg, ctx) {
 const estado = {ativo:false, ultimo:'', erro:'', falhas:0, eventos:0};
 let token = '', expira = 0, parar = null, tm = null;
 const base = () => String(cfg.baseUrl || perfil.base).replace(/\/+$/, '');
 const url = c => base() + c;
 async function obterToken(forcar) {
  if (!forcar && token && Date.now() < expira - 60000) return token;
  const t = perfil.token(cfg), r = await pedir('POST', url(t.caminho), {form:t.form, corpo:t.corpo});
  const lido = r.json && perfil.lerToken(r.json);
  if (r.status >= 300 || !lido?.token) throw new Error(`Login recusado pela ${perfil.rotulo} (HTTP ${r.status}). Confira Client ID, Client Secret e endereço.`);
  token = lido.token; expira = Date.now() + (Number(lido.expiraS) || 3600) * 1000;
  return token;
 }
 async function chamar(metodo, caminho, opc = {}) {
  let r = await pedir(metodo, url(caminho), {...opc, cabecalhos:{...(opc.cabecalhos || {}), Authorization:'Bearer ' + await obterToken()}});
  if (r.status === 401) r = await pedir(metodo, url(caminho), {...opc, cabecalhos:{...(opc.cabecalhos || {}), Authorization:'Bearer ' + await obterToken(true)}});
  return r;
 }
 async function ciclo() {
  const p = perfil.polling, r = await chamar('GET', p.caminho, {cabecalhos:p.cabecalhos(cfg)});
  if (r.status === 204 || r.status === 200 && !r.json) return;
  if (r.status >= 300) throw new Error(`Busca de eventos falhou na ${perfil.rotulo} (HTTP ${r.status}).`);
  const eventos = (Array.isArray(r.json) ? r.json : r.json?.events || r.json?.items || []).filter(Boolean);
  const confirmar = [];
  for (const e of eventos) {
   const ev = perfil.evento(e);
   try {
    if (ev.orderId) {
     if (ev.tipo === 'novo' || !ctx.pedidos.achar(canal, ev.orderId)) await buscarPedido(ev.orderId, ev.tipo);
     if (ev.tipo && ev.tipo !== 'novo') ctx.pedidos.status(canal, ev.orderId, ev.tipo, ev.nota);
     if (ev.alerta) ctx.pedidos.alerta(canal, ev.orderId, ev.alerta);
    }
    confirmar.push(ev.id); estado.eventos++;
   } catch (err) { log.erro(canal, 'evento', ev.id, err.message); estado.erro = err.message; } // sem ack: a plataforma reenvia
  }
  if (confirmar.length) { const a = perfil.ack, ra = await chamar('POST', a.caminho, {corpo:a.corpo(confirmar)}); if (ra.status >= 300) throw new Error('Confirmação de recebimento falhou (HTTP ' + ra.status + ').'); }
 }
 async function buscarPedido(id, tipo) {
  const r = await chamar('GET', perfil.detalhe(id));
  if (r.status >= 300 || !r.json) throw new Error(`Não consegui abrir o pedido ${id} (HTTP ${r.status}).`);
  const p = perfil.normalizar(r.json, cfg); p.canal = canal;
  const {novo} = ctx.pedidos.registrar(p);
  if (novo && tipo && tipo !== 'novo') ctx.pedidos.status(canal, p.idExterno, tipo);
  return p;
 }
 const intervalo = () => Math.max(5, Number(cfg.intervaloS) || 30) * 1000;
 async function volta() {
  if (!estado.ativo) return;
  try { await ciclo(); estado.erro = ''; estado.falhas = 0; estado.ultimo = new Date().toISOString(); }
  catch (e) { estado.erro = e.message; estado.falhas++; if (estado.falhas <= 3 || estado.falhas % 20 === 0) log.erro(canal, e.message); }
  if (estado.ativo) tm = setTimeout(volta, Math.min(intervalo() * 2 ** Math.min(estado.falhas, 4), 300000));
 }
 return {
  canal, rotulo:perfil.rotulo, estado,
  iniciar() { if (estado.ativo) return; estado.ativo = true; log.info(canal, 'iniciado'); volta(); },
  parar() { estado.ativo = false; clearTimeout(tm); },
  async testar() { await obterToken(true); await ciclo(); estado.ultimo = new Date().toISOString(); estado.erro = ''; return `Conectado à ${perfil.rotulo}. Login aceito e busca de pedidos funcionando.`; },
  async acao(pedido, acao, dados = {}) {
   const a = perfil.acoes[acao];
   if (!a) throw new Error(`A ${perfil.rotulo} não aceita a ação "${acao}".`);
   const r = await chamar('POST', a.caminho(pedido.idExterno), {corpo:a.corpo ? a.corpo(dados) : undefined});
   if (r.status >= 300) throw new Error(`${perfil.rotulo} recusou "${acao}" (HTTP ${r.status}${r.json?.message ? ': ' + r.json.message : r.json?.error?.message ? ': ' + r.json.error.message : ''}).`);
   return a.status || null;
  },
  async buscarPedido(id) { return buscarPedido(id); }
 };
}
module.exports = {criar};
