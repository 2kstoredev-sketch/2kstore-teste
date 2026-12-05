'use strict';
// Regras de cardápio para restaurante, bar e pizzaria: tamanhos (P/M/G/GG/Extra), happy hour e dias de venda.
// Funções puras, usadas pela 2kStore (navegador) e pelo 2K Service (garçom no celular), para o preço ser o mesmo em todo lugar.
// Só valem quando o recurso está ligado na Implantação; com o recurso desligado o produto é vendido como sempre.
(function (raiz) {
 const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
 const TAMANHOS = [['P', 'Pequena'], ['M', 'Média'], ['G', 'Grande'], ['GG', 'Gigante'], ['EX', 'Extra']];
 const CANAIS = [['pdv', 'Balcão (PDV)'], ['mesa', 'Mesa'], ['comanda', 'Comanda'], ['delivery', 'Delivery']];
 const minutos = t => { const m = String(t || '').match(/^(\d{1,2}):(\d{2})/); return m ? Math.min(24 * 60, Number(m[1]) * 60 + Number(m[2])) : null; };

 // Tamanhos com preço, na ordem P, M, G, GG, Extra. p.tamanhos = {P:{nome, preco}, ...} (preço em centavos).
 function tamanhosDe(p, ligado) {
  if (!ligado || !p || !p.tamanhos || typeof p.tamanhos !== 'object') return [];
  return TAMANHOS.map(([sigla, padrao]) => { const t = p.tamanhos[sigla] || {}; return {sigla, nome:String(t.nome || '').trim() || padrao, preco:Math.round(Number(t.preco) || 0)}; }).filter(t => t.preco > 0);
 }
 const tamanhoDe = (p, sigla, ligado) => tamanhosDe(p, ligado).find(t => t.sigla === String(sigla || '').toUpperCase()) || null;
 const descricaoComTamanho = (p, t) => `${p.descricao} (${t.nome})`;

 // Happy hour: p.hh = {ativo, modo:'pct'|'preco', pct, preco, ini:'17:00', fim:'20:00', d0..d6, pdv, mesa, comanda, delivery}.
 // Faixa que passa da meia-noite (22:00 às 02:00) vale para o dia em que começou. Início igual ao fim = o dia todo.
 function hhVigente(p, canal, quando, ligado) {
  const h = p && p.hh; if (!ligado || !h || !h.ativo) return false;
  if (!(h.modo === 'preco' ? Number(h.preco) > 0 : Number(h.pct) > 0)) return false;
  if (canal && h[canal] === false) return false;
  const d = quando.getDay(), m = quando.getHours() * 60 + quando.getMinutes(), ini = minutos(h.ini) ?? 0, fim = minutos(h.fim) ?? 0;
  let dia = d, dentro;
  if (ini === fim) dentro = true;
  else if (ini < fim) dentro = m >= ini && m < fim;
  else if (m >= ini) dentro = true;
  else { dentro = m < fim; dia = (d + 6) % 7; }
  return dentro && !!h['d' + dia];
 }
 // Preço com o happy hour aplicado (centavos). Desconto em %; ou preço fixo, que nunca encarece o produto.
 function aplicarHH(p, preco, canal, quando, ligado) {
  if (!hhVigente(p, canal, quando, ligado)) return {preco, hh:false};
  const h = p.hh, novo = h.modo === 'preco' ? Math.min(preco, Math.round(Number(h.preco))) : Math.round(preco * (100 - Math.min(100, Number(h.pct))) / 100);
  return {preco:Math.max(0, novo), hh:novo < preco};
 }
 // Dias em que o produto pode ser vendido: p.diasVenda = {d0..d6}. Sem a configuração, todos os dias.
 function bloqueioDia(p, quando, ligado) {
  const v = p && p.diasVenda; if (!ligado || !v || typeof v !== 'object') return '';
  const ok = DIAS.map((_, i) => v['d' + i] !== false);
  if (ok.every(Boolean) || ok[quando.getDay()]) return '';
  const lista = DIAS.filter((_, i) => ok[i]);
  return lista.length ? `${p.descricao} só é vendido em: ${lista.join(', ')}.` : `${p.descricao} está sem nenhum dia de venda marcado.`;
 }
 // Uma chamada só para quem lança o item: confere o dia, aplica o tamanho escolhido e o happy hour.
 // recursos = {tamanhos:bool, happyHour:bool}. Devolve {erro} ou {preco, descricao, tamanho, hh}.
 function precoItem(p, {canal = 'pdv', tamanho = '', quando = new Date(), recursos = {}, precoBase = null} = {}) {
  const bloq = bloqueioDia(p, quando, recursos.happyHour); if (bloq) return {erro:bloq};
  const tams = tamanhosDe(p, recursos.tamanhos);
  let preco = precoBase, descricao = p.descricao, sigla = '';
  if (tams.length) {
   const t = tams.find(x => x.sigla === String(tamanho || '').toUpperCase());
   if (!t) return {erro:`Escolha o tamanho de ${p.descricao}.`, tamanhos:tams};
   preco = t.preco; descricao = descricaoComTamanho(p, t); sigla = t.sigla;
  }
  if (preco === null) return {erro:'Preço não informado.'};
  const r = aplicarHH(p, preco, canal, quando, recursos.happyHour);
  return {preco:r.preco, descricao, tamanho:sigla, hh:r.hh, precoCheio:preco};
 }
 const api = {DIAS, TAMANHOS, CANAIS, minutos, tamanhosDe, tamanhoDe, descricaoComTamanho, hhVigente, aplicarHH, bloqueioDia, precoItem};
 if (typeof module !== 'undefined' && module.exports) module.exports = api; else raiz.regrasCardapio = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
