'use strict';
// Simulador de balança serial para testar o PDV/ACBrMonitor sem ter a balança (Windows + par de portas virtuais com0com).
// Responde ao ENQ (0x05) com STX + peso + ETX, no estilo Filizola/Toledo. Sem dependências.
//
// Uso:  node simulador-balanca.js COM11 [velocidade] [formato]
//   formato: 5 (padrão, 5 dígitos em gramas: 00352), 6 (6 dígitos: 000352) ou ponto (00.352)
// O peso vem do arquivo peso.txt ao lado deste arquivo (mude com o simulador ligado):
//   0,352  → peso normal     I → instável     N → negativo     S → sobrecarga     0 → sem peso
// Teste fora do Windows (sem porta): node simulador-balanca.js --resposta 0,352 5
const fs = require('fs'), path = require('path'), {execSync} = require('child_process');
const STX = 0x02, ETX = 0x03, ENQ = 0x05;
const arqPeso = path.join(__dirname, 'peso.txt');

function montarResposta(pesoTxt, formato = '5') {
 const t = String(pesoTxt ?? '').trim().toUpperCase(), n = formato === '6' ? 6 : 5;
 let corpo;
 if (/^[INS]$/.test(t)) corpo = t.repeat(n);
 else {
  const kg = Number(t.replace(',', '.')) || 0, g = Math.round(kg * 1000);
  corpo = formato === 'ponto' ? (g / 1000).toFixed(3).padStart(6, '0') : String(g).padStart(n, '0').slice(-n);
 }
 return Buffer.concat([Buffer.from([STX]), Buffer.from(corpo, 'latin1'), Buffer.from([ETX])]);
}
const pesoAtual = () => { try { return fs.readFileSync(arqPeso, 'utf8'); } catch { return '0,352'; } };

if (require.main === module) {
 const [arg1, arg2, arg3] = process.argv.slice(2);
 if (arg1 === '--resposta') { process.stdout.write(JSON.stringify(montarResposta(arg2, arg3 || '5').toString('latin1')) + '\n'); process.exit(0); }
 if (!arg1 || !/^COM\d+$/i.test(arg1)) { console.log('Uso: node simulador-balanca.js COM11 [9600] [5|6|ponto]'); process.exit(1); }
 if (process.platform !== 'win32') { console.log('A porta COM só existe no Windows. Use --resposta para ver o que seria enviado.'); process.exit(1); }
 const porta = arg1.toUpperCase(), vel = Number(arg2) || 9600, formato = arg3 || '5';
 if (!fs.existsSync(arqPeso)) fs.writeFileSync(arqPeso, '0,352');
 execSync(`mode ${porta} BAUD=${vel} PARITY=n DATA=8 STOP=1 to=on`, {stdio:'ignore'});
 const fd = fs.openSync('\\\\.\\' + porta, 'r+'), b = Buffer.alloc(1);
 console.log(`Simulador de balança em ${porta} (${vel}, formato ${formato}). Edite ${arqPeso} para mudar o peso. Ctrl+C para sair.`);
 for (;;) { // leitura bloqueante: este processo só faz isso
  let lidos = 0; try { lidos = fs.readSync(fd, b, 0, 1, null); } catch { continue; }
  if (lidos && b[0] === ENQ) { const r = montarResposta(pesoAtual(), formato); fs.writeSync(fd, r); console.log(new Date().toLocaleTimeString(), 'ENQ → enviado', JSON.stringify(r.toString('latin1'))); }
 }
}
module.exports = {montarResposta};
