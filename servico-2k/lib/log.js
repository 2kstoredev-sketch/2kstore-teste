'use strict';
const fs = require('fs'), path = require('path');
let arq = null; const recentes = [];
function iniciar(pasta) { arq = path.join(pasta, 'servico.log'); try { if (fs.statSync(arq).size > 2e6) fs.renameSync(arq, arq + '.antigo'); } catch {} }
function log(nivel, ...partes) {
 const linha = `${new Date().toISOString()} ${nivel} ${partes.join(' ')}`;
 console.log(linha); if (nivel === 'ERRO') { recentes.push(linha); if (recentes.length > 60) recentes.shift(); }
 if (arq) try { fs.appendFileSync(arq, linha + '\n'); } catch {}
}
module.exports = {recentes:() => recentes.slice(), iniciar, info:(...a) => log('INFO', ...a), erro:(...a) => log('ERRO', ...a)};
