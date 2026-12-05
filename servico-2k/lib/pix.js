'use strict';
// Pix com confirmação automática pelo banco. O token do banco fica só aqui no 2K Service (nunca vai para o caixa nem para o navegador).
// O caixa pede a cobrança (/pix/cobrar), mostra o QR Code e pergunta de tempos em tempos (/pix/status/:id); pago, a venda segue sozinha.
// Provedores: Mercado Pago (API de pagamentos, payment_method_id "pix"). Outros bancos entram aqui com a mesma interface.
const crypto = require('crypto');
const {pedir} = require('./http');
const PROVEDORES = {
 mercadopago:{
  nome:'Mercado Pago',
  async cobrar(cfg, {valor, descricao, referencia}) {
   const r = await pedir('POST', (cfg.url || 'https://api.mercadopago.com') + '/v1/payments', {tempoMs:20000, cabecalhos:{Authorization:'Bearer ' + cfg.token, 'X-Idempotency-Key':referencia || crypto.randomUUID()},
    corpo:{transaction_amount:Math.round(valor) / 100, description:String(descricao || 'Venda').slice(0, 60), payment_method_id:'pix', external_reference:referencia || '', payer:{email:cfg.email || 'pagador@email.com'},
     date_of_expiration:new Date(Date.now() + (Number(cfg.minutos) || 15) * 60000).toISOString().replace('Z', '-00:00')}});
   if (r.status === 401 || r.status === 403) throw new Error('O Mercado Pago recusou o token. Confira em Integrações › 2K Service › Pix.');
   if (r.status >= 300) throw new Error('Mercado Pago: ' + (r.json?.message || 'erro ' + r.status));
   const t = r.json?.point_of_interaction?.transaction_data || {};
   if (!t.qr_code) throw new Error('O Mercado Pago não devolveu o QR Code do Pix (a conta tem chave Pix cadastrada?).');
   return {id:String(r.json.id), copiaECola:t.qr_code, status:r.json.status};
  },
  async status(cfg, id) {
   const r = await pedir('GET', (cfg.url || 'https://api.mercadopago.com') + '/v1/payments/' + encodeURIComponent(id), {tempoMs:15000, cabecalhos:{Authorization:'Bearer ' + cfg.token}});
   if (r.status >= 300) throw new Error('Mercado Pago: ' + (r.json?.message || 'erro ' + r.status));
   return {pago:r.json.status === 'approved', status:r.json.status, valor:Math.round((r.json.transaction_amount || 0) * 100), pagador:r.json.payer?.first_name || ''};
  },
  async cancelar(cfg, id) { await pedir('PUT', (cfg.url || 'https://api.mercadopago.com') + '/v1/payments/' + encodeURIComponent(id), {tempoMs:15000, cabecalhos:{Authorization:'Bearer ' + cfg.token}, corpo:{status:'cancelled'}}).catch(() => {}); }
 }
};
function criar(cfg, log) {
 const prov = () => { const p = PROVEDORES[cfg.provedor]; if (!p || !cfg.token) throw new Error('Pix automático desligado: configure o banco em Integrações › 2K Service › Pix.'); return p; };
 const cobrancas = new Map(); // id → {valor, em}: só confirma o que foi pedido por aqui
 return {
  ativo:() => !!(PROVEDORES[cfg.provedor] && cfg.token),
  provedores:Object.fromEntries(Object.entries(PROVEDORES).map(([k, v]) => [k, v.nome])),
  async cobrar(b) {
   const valor = Math.round(Number(b.valor)); if (!(valor > 0) || valor > 100000000) throw new Error('Valor do Pix inválido.');
   const r = await prov().cobrar(cfg, {valor, descricao:b.descricao, referencia:String(b.referencia || '').slice(0, 60) || undefined});
   cobrancas.set(r.id, {valor, em:Date.now()}); log.info('pix', `cobrança ${r.id} de ${valor} centavos (${PROVEDORES[cfg.provedor].nome})`);
   for (const [k, v] of cobrancas) if (Date.now() - v.em > 864e5) cobrancas.delete(k);
   return r;
  },
  async status(id) {
   const c = cobrancas.get(String(id)); if (!c) throw new Error('Cobrança Pix desconhecida.');
   const s = await prov().status(cfg, id);
   if (s.pago && s.valor !== c.valor) return {...s, pago:false, erro:`O valor pago (${s.valor / 100}) é diferente do cobrado.`};
   return s;
  },
  async cancelar(id) { if (cobrancas.has(String(id))) await prov().cancelar(cfg, id); cobrancas.delete(String(id)); return {ok:true}; }
 };
}
module.exports = {criar, PROVEDORES};
