'use strict';
// Dados do produto pelo código de barras (GTIN/EAN): descrição, NCM, marca e foto. Usada no cadastro de produto e na entrada de nota.
// Fontes: Cosmos da Bluesoft (com token; tem NCM) e Open Food Facts (gratuita, sem token), nessa ordem.
// O token fica só aqui no 2K Service (Integrações › 2K Service › Código de barras). Respostas ficam guardadas 30 dias.
const https = require('https'), http = require('http'), path = require('path'), {abrir} = require('./armazem');
function baixar(url, {cabecalhos = {}, limite = 2e6, tempoMs = 15000} = {}, redir = 0) {
 return new Promise((ok, falha) => {
  const r = (url.startsWith('http:') ? http : https).get(url, {headers:{'User-Agent':'2K Service (K INFOR)', ...cabecalhos}, timeout:tempoMs}, res => {
   if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redir < 3) { res.resume(); return baixar(new URL(res.headers.location, url).href, {cabecalhos, limite, tempoMs}, redir + 1).then(ok, falha); }
   const partes = []; let tam = 0;
   res.on('data', d => { tam += d.length; if (tam > limite) { r.destroy(new Error('Arquivo grande demais.')); } else partes.push(d); });
   res.on('end', () => ok({status:res.statusCode, tipo:res.headers['content-type'] || '', corpo:Buffer.concat(partes)}));
  });
  r.on('timeout', () => r.destroy(new Error('Tempo esgotado na consulta do código de barras.'))); r.on('error', falha);
 });
}
function criar(cfg, {pasta}) {
 const C = abrir(path.join(pasta, 'gtin-cache.json'), {}), cache = C.dados;
 // Foto pela URL (vira data URL, para gravar na galeria do produto).
 async function foto(url) { if (!url) return ''; try { const im = await baixar(url, {limite:1.5e6}); if (im.status === 200 && /^image\//.test(im.tipo)) return `data:${im.tipo.split(';')[0]};base64,${im.corpo.toString('base64')}`; } catch { /* sem foto */ } return ''; }
 // Cosmos (Bluesoft): base brasileira, com NCM. Precisa do token.
 async function cosmos(gtin) {
  const r = await baixar(`${cfg.url || 'https://api.cosmos.bluesoft.com.br'}/gtins/${gtin}.json`, {cabecalhos:{'X-Cosmos-Token':cfg.token, Accept:'application/json'}});
  if (r.status === 404) return null;
  if (r.status === 401 || r.status === 403) throw new Error('Token do Cosmos recusado.');
  if (r.status === 429) throw new Error('Limite de consultas do Cosmos atingido hoje.');
  if (r.status !== 200) throw new Error('Cosmos respondeu ' + r.status);
  const j = JSON.parse(r.corpo.toString('utf8'));
  return {ok:true, gtin, fonte:'Cosmos', descricao:j.description || '', ncm:(j.ncm?.code || '').replace(/\D/g, ''), marca:j.brand?.name || '', imagem:await foto(j.thumbnail)};
 }
 // Open Food Facts: base aberta e gratuita (alimentos, bebidas, higiene). Não traz NCM. Usada sem token ou quando o Cosmos não conhece o código.
 async function openFood(gtin) {
  const r = await baixar(`${cfg.urlOff || 'https://world.openfoodfacts.org'}/api/v2/product/${gtin}.json?fields=product_name,product_name_pt,generic_name,brands,quantity,image_front_url,image_url`, {cabecalhos:{Accept:'application/json'}});
  if (r.status === 404) return null;
  if (r.status !== 200) throw new Error('Open Food Facts respondeu ' + r.status);
  const j = JSON.parse(r.corpo.toString('utf8')), p = j.product; if (!p || j.status === 0) return null;
  const nome = [p.product_name_pt || p.product_name || p.generic_name || '', p.quantity || ''].filter(Boolean).join(' ').trim();
  return {ok:true, gtin, fonte:'Open Food Facts', descricao:nome, ncm:'', marca:String(p.brands || '').split(',')[0].trim(), imagem:await foto(p.image_front_url || p.image_url)};
 }
 async function consultar(gtin) {
  gtin = String(gtin).replace(/\D/g, ''); if (!/^\d{8,14}$/.test(gtin)) throw new Error('Código de barras inválido.');
  const c = cache[gtin]; if (c && Date.now() - c.em < 30 * 864e5) return c.r;
  let v = null, erro = null;
  if (cfg.token) { try { v = await cosmos(gtin); } catch (e) { erro = e; } }
  if (!v && cfg.openFood !== false) { try { v = await openFood(gtin); } catch (e) { erro = erro || e; } }
  if (!v && erro) throw erro;
  if (!v) v = {ok:false, erro:cfg.token ? 'Código de barras não encontrado no Cosmos nem no Open Food Facts.' : 'Código de barras não encontrado no Open Food Facts. Com o token do Cosmos (cosmos.bluesoft.com.br) a busca cobre bem mais produtos.'};
  cache[gtin] = {em:v.ok ? Date.now() : Date.now() - 29 * 864e5, r:{...v, ...(v.imagem && v.imagem.length >= 400000 ? {imagem:''} : {})}}; C.agora();
  return v;
 }
 return {consultar};
}
module.exports = {criar, baixar};
