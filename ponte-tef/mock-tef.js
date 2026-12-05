'use strict';
// Gerenciador TEF de mentira, só para testar a ponte sem SiTef: observa a pasta de requisição e responde no protocolo de arquivos.
// Valor terminado em 13 centavos = negada; terminado em 99 = demora (cliente digitando a senha). Uso: TEF_REQ=... TEF_RESP=... node mock-tef.js
const fs = require('fs'), path = require('path');
const REQ = process.env.TEF_REQ, RESP = process.env.TEF_RESP; fs.mkdirSync(REQ, {recursive:true}); fs.mkdirSync(RESP, {recursive:true});
const f = (i, v) => `${i} = ${v}\r\n`, log = [];
const ler = t => Object.fromEntries(String(t).split(/\r?\n/).map(l => /^\s*(\d{3}-\d{3})\s*=\s*(.*)$/.exec(l)).filter(Boolean).map(m => [m[1], m[2]]));
let nsu = 1000;
setInterval(() => {
 const p = path.join(REQ, 'IntPos.001'); if (!fs.existsSync(p)) return;
 const t = fs.readFileSync(p, 'latin1'); fs.unlinkSync(p); const c = ler(t), h = c['000-000']; log.push(h); fs.writeFileSync(path.join(RESP, 'mock.log'), log.join('\n'));
 fs.writeFileSync(path.join(RESP, 'IntPos.STS'), f('000-000', h) + f('001-000', c['001-000'] || '') + f('009-000', 0) + f('999-999', 0));
 if (h === 'CNF' || h === 'NCN') return;
 const valor = Number(c['003-000'] || 0), negada = valor % 100 === 13, demora = valor % 100 === 99 ? 1500 : 300;
 setTimeout(() => {
  let r = f('000-000', h) + f('001-000', c['001-000'] || '') + f('002-000', c['002-000'] || '');
  if (h === 'ATV') r += f('009-000', 0);
  else if (negada) r += f('003-000', valor) + f('009-000', 51) + f('030-000', 'TRANSACAO NEGADA - SALDO INSUFICIENTE');
  else if (h === 'ADM') r += f('009-000', 0) + f('028-000', 2) + f('029-001', '"RELATORIO GERENCIAL"') + f('029-002', '"MOCK 2KSTORE"');
  else { nsu++; const lin = ['"    COMPROVANTE TEF (MOCK)    "', `"VALOR: ${(valor / 100).toFixed(2)}"`, `"NSU: ${nsu}"`, '"AUTORIZACAO: 654321"']; r += f('003-000', valor) + f('009-000', 0) + f('010-000', 'REDE MOCK') + f('011-000', valor % 2 ? 'DEBITO' : 'CREDITO') + f('012-000', nsu) + f('013-000', 654321) + f('022-000', new Date().toISOString().slice(0, 10).replace(/-/g, '')) + f('023-000', '120000') + f('027-000', 'F' + nsu) + f('040-000', 'VISA') + f('028-000', lin.length) + lin.map((l, i) => f('029-' + String(i + 1).padStart(3, '0'), l)).join(''); }
  fs.writeFileSync(path.join(RESP, 'IntPos.001'), r + f('999-999', 0));
 }, demora);
}, 100);
console.log('Mock do gerenciador TEF observando', REQ);
