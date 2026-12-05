// 2Kcloud — senhas (scrypt com sal), sessões e limite de tentativas de login.
'use strict';
const crypto = require('node:crypto');

const N = 16384, TAM = 32;

function gerarHash(senha) {
  const sal = crypto.randomBytes(16);
  const h = crypto.scryptSync(String(senha), sal, TAM, { N });
  return `scrypt$${N}$${sal.toString('base64')}$${h.toString('base64')}`;
}

function conferir(senha, guardado) {
  const [tipo, n, sal, h] = String(guardado).split('$');
  if (tipo !== 'scrypt') return false;
  const esperado = Buffer.from(h, 'base64');
  const calc = crypto.scryptSync(String(senha), Buffer.from(sal, 'base64'), esperado.length, { N: Number(n) });
  return crypto.timingSafeEqual(calc, esperado);
}

const token = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');

// Senha legível para entregar ao lojista (sem letras que confundem: 0/O, 1/l/I).
function senhaProvisoria() {
  const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.randomBytes(10), b => a[b % a.length]).join('');
}

// Limite simples: 8 tentativas erradas a cada 15 minutos por IP e e-mail.
const tentativas = new Map();
function bloqueado(chave) {
  const t = tentativas.get(chave);
  if (!t) return false;
  if (Date.now() - t.inicio > 15 * 60000) { tentativas.delete(chave); return false; }
  return t.n >= 8;
}
function errou(chave) {
  const t = tentativas.get(chave);
  if (!t || Date.now() - t.inicio > 15 * 60000) tentativas.set(chave, { n: 1, inicio: Date.now() });
  else t.n++;
}
const acertou = chave => tentativas.delete(chave);

// Limite por janela de tempo (pedidos públicos, cupons, avaliações): true quando passou do limite.
const contadores = new Map();
function excedeu(chave, max, janelaMs) {
  const agora = Date.now(), t = contadores.get(chave);
  if (!t || agora - t.inicio > janelaMs) { contadores.set(chave, { n: 1, inicio: agora, janela: janelaMs }); return false; }
  return ++t.n > max;
}
// Limpa contadores vencidos para a memória não crescer sem fim.
setInterval(() => {
  const agora = Date.now();
  for (const [k, t] of tentativas) if (agora - t.inicio > 15 * 60000) tentativas.delete(k);
  for (const [k, t] of contadores) if (agora - t.inicio > t.janela) contadores.delete(k);
}, 5 * 60000).unref();

// A sessão fica no banco só como hash: um backup vazado não dá acesso a ninguém.
const hashSessao = t => crypto.createHash('sha256').update(String(t)).digest('base64url');

module.exports = { gerarHash, conferir, token, senhaProvisoria, bloqueado, errou, acertou, excedeu, hashSessao };
