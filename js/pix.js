'use strict';
// Pix "copia e cola" e QR Code com valor (BR Code do Banco Central: EMV + CRC16-CCITT), gerado no próprio aparelho, sem internet.
// Usado no caixa (2KPDV), na 2Kcloud e no 2Kclick. A confirmação automática pelo banco (Mercado Pago, …) fica no 2K Service.
const PIX = (() => {
 const tlv = (id, v) => id + String(v.length).padStart(2, '0') + v;
 const limpa = (t, max) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 .\-@]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
 function crc16(s) {
  let c = 0xFFFF;
  for (let i = 0; i < s.length; i++) { c ^= s.charCodeAt(i) << 8; for (let b = 0; b < 8; b++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; }
  return c.toString(16).toUpperCase().padStart(4, '0');
 }
 // Chave no formato que o Pix aceita: CPF/CNPJ só números, celular com +55, e-mail em minúsculas, aleatória como está.
 function chaveNormal(chave, tipo = '') {
  const t = String(chave || '').trim(), d = t.replace(/\D/g, '');
  if (/e-?mail/i.test(tipo) || t.includes('@')) return t.toLowerCase();
  if (/celular|telefone/i.test(tipo) || /^\+55/.test(t)) return '+55' + d.replace(/^55(?=\d{10,11}$)/, '');
  if (/cpf|cnpj/i.test(tipo) || /^\d{11}$|^\d{14}$/.test(d) && d.length === t.replace(/[.\-\/\s]/g, '').length) return d;
  return t; // aleatória (EVP)
 }
 // {chave, nome, cidade, valor (centavos), txid, descricao} → texto do "copia e cola" (o mesmo que vai no QR Code).
 function copiaECola({chave, nome, cidade, valor = 0, txid = '***', descricao = '', tipo = ''}) {
  const k = chaveNormal(chave, tipo); if (!k) throw new Error('Cadastre a chave Pix na forma de pagamento.');
  const conta = tlv('00', 'br.gov.bcb.pix') + tlv('01', k) + (descricao ? tlv('02', limpa(descricao, 40)) : '');
  const id = limpa(txid, 25).replace(/[^A-Za-z0-9]/g, '') || '***';
  let p = tlv('00', '01') + tlv('26', conta) + tlv('52', '0000') + tlv('53', '986') + (valor > 0 ? tlv('54', (valor / 100).toFixed(2)) : '') + tlv('58', 'BR')
   + tlv('59', limpa(nome, 25).toUpperCase() || 'RECEBEDOR') + tlv('60', limpa(cidade, 15).toUpperCase() || 'BRASIL') + tlv('62', tlv('05', id));
  p += '6304';
  return p + crc16(p);
 }
 // Confere o CRC de um "copia e cola" (para testar o que veio do banco ou de outra tela).
 const valido = s => typeof s === 'string' && s.length > 8 && crc16(s.slice(0, -4)) === s.slice(-4).toUpperCase();
 return {copiaECola, crc16, chaveNormal, valido};
})();
if (typeof module !== 'undefined') module.exports = PIX;
