'use strict';
// Cliente HTTP mínimo (sem dependências) usado pelos conectores.
const http = require('http'), https = require('https'), {URL} = require('url');
function pedir(metodo, url, {cabecalhos = {}, corpo, form, tempoMs = 20000} = {}) {
 return new Promise((ok, falha) => {
  let u; try { u = new URL(url); } catch { return falha(new Error('Endereço inválido: ' + url)); }
  const lib = u.protocol === 'https:' ? https : http;
  const h = {Accept:'application/json', ...cabecalhos};
  let dados = null;
  if (form) { dados = new URLSearchParams(form).toString(); h['Content-Type'] = 'application/x-www-form-urlencoded'; }
  else if (corpo !== undefined) { dados = JSON.stringify(corpo); h['Content-Type'] = 'application/json'; }
  if (dados) h['Content-Length'] = Buffer.byteLength(dados);
  const r = lib.request({method:metodo, hostname:u.hostname, port:u.port || undefined, path:u.pathname + u.search, headers:h, timeout:tempoMs}, res => {
   const partes = [];
   res.on('data', d => partes.push(d));
   res.on('end', () => { const texto = Buffer.concat(partes).toString('utf8'); let json = null; try { json = texto ? JSON.parse(texto) : null; } catch {} ok({status:res.statusCode, json, texto}); });
  });
  r.on('timeout', () => r.destroy(new Error('Tempo esgotado ao falar com ' + u.host)));
  r.on('error', e => falha(new Error(e.code === 'ENOTFOUND' || e.code === 'ECONNREFUSED' ? 'Sem conexão com ' + u.host + ' (' + e.code + ')' : e.message)));
  if (dados) r.write(dados);
  r.end();
 });
}
module.exports = {pedir};
