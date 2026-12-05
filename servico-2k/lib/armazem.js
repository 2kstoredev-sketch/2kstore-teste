'use strict';
// Guarda dados em arquivo JSON com gravação atômica (grava em .tmp e renomeia), para não corromper se faltar energia.
const fs = require('fs');
function abrir(arq, padrao) {
 let dados = JSON.parse(JSON.stringify(padrao)), t = null;
 try { Object.assign(dados, JSON.parse(fs.readFileSync(arq, 'utf8'))); } catch {}
 const agora = () => { clearTimeout(t); t = null; const tmp = arq + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(dados, null, 1)); fs.renameSync(tmp, arq); };
 const gravar = () => { if (!t) t = setTimeout(agora, 300); };
 return {dados, gravar, agora};
}
module.exports = {abrir};
