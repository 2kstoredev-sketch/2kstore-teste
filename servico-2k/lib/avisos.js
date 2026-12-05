'use strict';
// Avisos ao dono e ao gerente: tudo o que a auditoria registra (desconto, cancelamento, alteração de venda, sangria, diferença
// no fechamento, reabertura de caixa, venda a prazo, preço alterado, ajuste de estoque, nota cancelada...) pode ir para o
// Telegram, o WhatsApp (API oficial da Meta) e o e-mail. O dono escolhe os assuntos e se quer na hora ou um resumo a cada X minutos.
// Os avisos ficam numa fila em disco: sem internet, saem quando ela voltar (até 5 tentativas cada).
const path = require('path');
const {pedir} = require('./http');
const {abrir} = require('./armazem');

const TITULO_CAT = {caixa:'Caixa', venda:'Vendas', mesa:'Mesa/comanda/delivery', estoque:'Estoque', cadastro:'Cadastros e preços', fiscal:'Notas fiscais', financeiro:'Financeiro', acesso:'Acesso e permissões'};
const reais = c => 'R$ ' + (Math.round(Number(c) || 0) / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const hora = iso => new Date(iso).toLocaleString('pt-BR', {timeZone:'America/Fortaleza', day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'});

function criar(cfg, {pasta, log}) {
 const F = abrir(path.join(pasta, 'avisos.json'), {fila:[], docs:[], enviados:0, ultimoErro:''});
 const est = F.dados; est.docs ??= [];
 let timer = null, enviando = false, ultimoResumo = Date.now();

 const quer = a => cfg.ativo && (cfg.categorias ?? []).includes(a.categoria) && (!cfg.soGraves || a.gravidade === 'alta');
 const texto = a => `🔔 ${cfg.loja || 'Loja'}${a.caixa ? ' · caixa ' + a.caixa : ''}\n*${a.acao}*\n${a.detalhe || ''}\n${a.usuario || ''}${a.autorizadoPor && a.autorizadoPor !== a.usuario ? ' (autorizado por ' + a.autorizadoPor + ')' : ''} · ${hora(a.em)}`;
 // Chamado pelo 2K Service a cada gravação na base central.
 function observar(saidas) {
  let n = 0;
  for (const s of saidas) if (s.tabela === 'auditoria' && s.op === 'salvar' && s.reg && quer(s.reg)) { est.fila.push({id:s.reg.id, a:s.reg, tent:0}); n++; }
  if (n) { if (est.fila.length > 2000) est.fila.splice(0, est.fila.length - 2000); F.agora(); if (!(Number(cfg.resumoMin) > 0)) setTimeout(enviar, 200); }
 }
 // ---- canais ----
 async function telegram(msg) {
  const t = cfg.telegram ?? {}; if (!t.token || !t.chats) return;
  for (const chat of String(t.chats).split(/[\s,;]+/).filter(Boolean)) {
   const r = await pedir('POST', `${t.api || 'https://api.telegram.org'}/bot${t.token}/sendMessage`, {corpo:{chat_id:chat, text:msg.replace(/\*/g, '')}});
   if (r.status !== 200) throw new Error('Telegram: ' + (r.json?.description || r.status));
  }
 }
 async function whatsapp(msg, titulo) {
  const w = cfg.whatsapp ?? {}; if (!w.token || !w.telefoneId || !w.numeros) return;
  for (const num of String(w.numeros).split(/[\s,;]+/).map(x => x.replace(/\D/g, '')).filter(Boolean)) {
   // Com modelo aprovado na Meta, o aviso chega a qualquer hora; sem modelo, só dentro da janela de 24 h da conversa.
   const corpo = w.modelo ? {messaging_product:'whatsapp', to:num, type:'template', template:{name:w.modelo, language:{code:w.idioma || 'pt_BR'}, components:[{type:'body', parameters:[{type:'text', text:titulo.slice(0, 60)}, {type:'text', text:msg.replace(/\n+/g, ' · ').slice(0, 900)}]}]}}
    : {messaging_product:'whatsapp', to:num, type:'text', text:{body:msg.slice(0, 4000)}};
   const r = await pedir('POST', `${w.api || 'https://graph.facebook.com'}/v21.0/${w.telefoneId}/messages`, {cabecalhos:{Authorization:'Bearer ' + w.token}, corpo});
   if (r.status !== 200) throw new Error('WhatsApp: ' + (r.json?.error?.message || r.status));
  }
 }
 async function email(msg, titulo) {
  const e = cfg.email ?? {}; if (!e.chave || !e.de || !e.para) return;
  const para = String(e.para).split(/[\s,;]+/).filter(Boolean), html = '<pre style="font:14px Arial;white-space:pre-wrap">' + msg.replace(/[&<>]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;'}[c])).replace(/\*/g, '') + '</pre><p style="font:11px Arial;color:#666">2kStore · K\'INFOR Sistema PDV · (85) 98765-3651</p>';
  const assunto = `[${cfg.loja || '2kStore'}] ${titulo}`;
  const r = e.provedor === 'resend'
   ? await pedir('POST', 'https://api.resend.com/emails', {cabecalhos:{Authorization:'Bearer ' + e.chave}, corpo:{from:e.de, to:para, subject:assunto, html}})
   : await pedir('POST', 'https://api.brevo.com/v3/smtp/email', {cabecalhos:{'api-key':e.chave}, corpo:{sender:{email:e.de, name:cfg.loja || '2kStore'}, to:para.map(x => ({email:x})), subject:assunto, htmlContent:html}});
  if (r.status >= 300) throw new Error('E-mail: ' + (r.json?.message || r.status));
 }
 async function mandar(msg, titulo) {
  const erros = [];
  for (const [nome, fn] of [['telegram', telegram], ['whatsapp', whatsapp], ['email', email]]) { if (!cfg[nome]?.ativo) continue; try { await fn(msg, titulo); } catch (e) { erros.push(e.message); } }
  if (erros.length) throw new Error(erros.join(' · '));
 }
 async function enviar() {
  if (enviando || !cfg.ativo || !est.fila.length) return;
  const resumo = Number(cfg.resumoMin) > 0;
  if (resumo && Date.now() - ultimoResumo < cfg.resumoMin * 60000 && !est.fila.some(x => x.a.gravidade === 'alta')) return;
  enviando = true;
  try {
   if (resumo) {
    const lote = est.fila.slice(0, 40), porCat = {};
    for (const x of lote) (porCat[x.a.categoria] ??= []).push(x.a);
    const msg = `📋 ${cfg.loja || 'Loja'} · resumo de ${lote.length} ocorrência(s)\n` + Object.entries(porCat).map(([c, l]) => `\n*${TITULO_CAT[c] || c}*\n` + l.map(a => `• ${hora(a.em)} ${a.acao}: ${a.detalhe || ''} (${a.usuario || ''})`).join('\n')).join('\n');
    try { await mandar(msg.slice(0, 3800), `${lote.length} ocorrência(s)`); est.fila.splice(0, lote.length); est.enviados += lote.length; est.ultimoErro = ''; ultimoResumo = Date.now(); }
    catch (e) { for (const x of lote) x.tent++; est.ultimoErro = e.message; log.erro('avisos', e.message); }
   } else {
    for (const x of est.fila.slice(0, 20)) {
     try { await mandar(texto(x.a), x.a.acao); est.fila = est.fila.filter(y => y !== x); est.enviados++; est.ultimoErro = ''; }
     catch (e) { x.tent++; est.ultimoErro = e.message; log.erro('avisos', e.message); break; }
    }
   }
   const antes = est.fila.length; est.fila = est.fila.filter(x => x.tent < 5); if (est.fila.length < antes) log.erro('avisos', `${antes - est.fila.length} aviso(s) descartado(s) depois de 5 tentativas`);
  } finally { enviando = false; F.agora(); }
 }
 // ---- documentos (fechamento de caixa): texto + anexos (PDF, planilha) para os administradores ----
 // Usa os mesmos destinatários dos avisos (chats do Telegram, números do WhatsApp, e-mails). Não depende de "avisos ligados".
 const arquivo = a => new Blob([Buffer.from(a.base64 || '', 'base64')], {type:a.tipo || 'application/octet-stream'});
 // Destino próprio do documento (cliente, contador) dispensa o destino padrão dos avisos.
 const canalPronto = {telegram:(d = {}) => !!(cfg.telegram?.token && (d.chats?.length || cfg.telegram?.chats)), whatsapp:(d = {}) => !!(cfg.whatsapp?.token && cfg.whatsapp?.telefoneId && (d.numeros?.length || cfg.whatsapp?.numeros)), email:(d = {}) => !!(cfg.email?.chave && cfg.email?.de && (d.para?.length || cfg.email?.para))};
 async function docTelegram(doc) {
  const t = cfg.telegram, api = `${t.api || 'https://api.telegram.org'}/bot${t.token}`;
  for (const chat of (doc.chats?.length ? doc.chats : String(t.chats).split(/[\s,;]+/)).map(String).filter(Boolean)) {
   const r = await pedir('POST', `${api}/sendMessage`, {corpo:{chat_id:chat, text:`${doc.titulo}\n\n${doc.texto}`.replace(/\*/g, '').slice(0, 4000)}}); if (r.status !== 200) throw new Error('Telegram: ' + (r.json?.description || r.status));
   for (const a of doc.anexos || []) { const fd = new FormData(); fd.append('chat_id', chat); fd.append('document', arquivo(a), a.nome);
    const x = await fetch(`${api}/sendDocument`, {method:'POST', body:fd, signal:AbortSignal.timeout(60000)}); if (!x.ok) throw new Error('Telegram (arquivo): ' + ((await x.json().catch(() => ({}))).description || x.status)); }
  }
 }
 async function docWhatsapp(doc) {
  const w = cfg.whatsapp, base = `${w.api || 'https://graph.facebook.com'}/v21.0/${w.telefoneId}`, auth = {Authorization:'Bearer ' + w.token}, ids = [];
  for (const a of doc.anexos || []) { const fd = new FormData(); fd.append('messaging_product', 'whatsapp'); fd.append('type', a.tipo); fd.append('file', arquivo(a), a.nome);
   const x = await fetch(`${base}/media`, {method:'POST', headers:auth, body:fd, signal:AbortSignal.timeout(60000)}), j = await x.json().catch(() => ({})); if (!x.ok || !j.id) throw new Error('WhatsApp (arquivo): ' + (j.error?.message || x.status)); ids.push({id:j.id, nome:a.nome}); }
  if (!doc.numeros?.length) await whatsapp(doc.texto, doc.titulo.slice(0, 60)).catch(() => {}); // texto: com modelo aprovado chega sempre; sem modelo, só na janela de 24 h
  for (const num of String(doc.numeros?.length ? doc.numeros.join(' ') : w.numeros).split(/[\s,;]+/).map(x => x.replace(/\D/g, '')).filter(Boolean)) {
   for (const m of ids) { const r = await pedir('POST', `${base}/messages`, {cabecalhos:auth, corpo:{messaging_product:'whatsapp', to:num, type:'document', document:{id:m.id, filename:m.nome, caption:(doc.numeros?.length && m === ids[0] ? `${doc.titulo}\n\n${doc.texto}`.replace(/\*/g, '') : doc.titulo).slice(0, 1000)}}}); if (r.status !== 200) throw new Error('WhatsApp: ' + (r.json?.error?.message || r.status)); }
  }
 }
 async function docEmail(doc) {
  const e = cfg.email, para = doc.para?.length ? doc.para : String(e.para).split(/[\s,;]+/).filter(Boolean), html = `<pre style="font:14px Arial;white-space:pre-wrap">${doc.texto.replace(/[&<>]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;'}[c])).replace(/\*/g, '')}</pre><p style="font:12px Arial;color:#666">Este é um e-mail automático. Favor não responder.<br>KINFOR SISTEMA DE PDV E DELIVERY - (85) 98765-3651 / (85) 98590-9766</p>`;
  const r = e.provedor === 'resend'
   ? await pedir('POST', (e.api || 'https://api.resend.com') + '/emails', {cabecalhos:{Authorization:'Bearer ' + e.chave}, corpo:{from:e.de, to:para, subject:doc.titulo, html, attachments:(doc.anexos || []).map(a => ({filename:a.nome, content:a.base64}))}})
   : await pedir('POST', (e.api || 'https://api.brevo.com') + '/v3/smtp/email', {cabecalhos:{'api-key':e.chave}, corpo:{sender:{email:e.de, name:cfg.loja || '2kStore'}, to:para.map(x => ({email:x})), subject:doc.titulo, htmlContent:html, ...((doc.anexos || []).length ? {attachment:doc.anexos.map(a => ({name:a.nome, content:a.base64}))} : {})}});
  if (r.status >= 300) throw new Error('E-mail: ' + (r.json?.message || r.status));
 }
 const FN_DOC = {telegram:docTelegram, whatsapp:docWhatsapp, email:docEmail};
 // Tenta cada canal pedido; o que falhar fica na fila (em disco) e sai depois, até 8 tentativas.
 async function mandarDoc(item) {
  const erros = [];
  for (const k of Object.keys(item.pendentes)) { if (!canalPronto[k](item.doc)) { delete item.pendentes[k]; item.semConfig = [...new Set([...(item.semConfig || []), k])]; continue; }
   try { await FN_DOC[k](item.doc); delete item.pendentes[k]; item.enviados = [...new Set([...(item.enviados || []), k])]; } catch (e) { erros.push(e.message); } }
  return erros;
 }
 async function documento(doc) {
  if (!doc || !doc.titulo) throw new Error('Documento sem título.');
  const tam = (doc.anexos || []).reduce((t, a) => t + String(a.base64 || '').length, 0); if (tam > (doc.grande ? 26e6 : 3.5e6)) throw new Error(doc.grande ? 'O pacote passou de 19 MB, grande demais para e-mail. Baixe o pacote na tela e envie por outro meio.' : 'Anexos grandes demais.');
  const item = {id:String(doc.id || Date.now()), doc:{titulo:String(doc.titulo).slice(0, 200), texto:String(doc.texto || '').slice(0, 6000), anexos:(doc.anexos || []).slice(0, 4), // para/numeros: destinatários próprios (ex.: o contador)
   ...(Array.isArray(doc.para) ? {para:doc.para.map(String).slice(0, 10)} : {}), ...(Array.isArray(doc.numeros) ? {numeros:doc.numeros.map(String).slice(0, 10)} : {}), ...(Array.isArray(doc.chats) ? {chats:doc.chats.map(String).slice(0, 10)} : {})}, pendentes:Object.fromEntries(['email', 'telegram', 'whatsapp'].filter(k => doc.canais?.[k]).map(k => [k, 1])), tent:0, em:new Date().toISOString()};
  const erros = await mandarDoc(item);
  if (Object.keys(item.pendentes).length) { est.docs = est.docs.filter(x => x.id !== item.id); est.docs.push({...item, tent:1, erro:erros.join(' · ')}); F.agora(); log.erro('avisos', 'fechamento na fila: ' + erros.join(' · ')); }
  return {enviados:item.enviados || [], semConfig:item.semConfig || [], naFila:Object.keys(item.pendentes), erro:erros.join(' · ')};
 }
 async function reenviarDocs() {
  for (const item of est.docs.slice()) { const erros = await mandarDoc(item); item.tent++; item.erro = erros.join(' · ');
   if (!Object.keys(item.pendentes).length || item.tent >= 8) est.docs = est.docs.filter(x => x !== item); }
  F.agora();
 }
 setInterval(() => { if (est.docs.length) reenviarDocs().catch(e => log.erro('avisos', e.message)); }, 120000).unref?.();
 return {
  observar, documento,
  iniciar() { this.parar(); if (cfg.ativo) timer = setInterval(enviar, 30000); },
  parar() { if (timer) clearInterval(timer); timer = null; },
  estado:() => ({ativo:!!cfg.ativo, fila:est.fila.length, docsNaFila:est.docs.length, enviados:est.enviados, ultimoErro:est.ultimoErro}),
  async testar() { await mandar(`🔔 ${cfg.loja || 'Loja'}\nTeste de aviso da 2kStore: se você recebeu, está tudo certo.\n${hora(new Date().toISOString())}`, 'Teste de aviso'); return 'Aviso de teste enviado.'; },
  enviar,
 };
}
module.exports = {criar, TITULO_CAT};
