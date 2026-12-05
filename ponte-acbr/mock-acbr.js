'use strict';
// ACBrMonitor de mentira, só para testar a ponte e a 2kStore sem certificado. NÃO emite nota de verdade.
const net = require('net'), fs = require('fs'), os = require('os'), path = require('path');
// SEFAZ fora do ar no simulador: crie o arquivo abaixo (ou MOCK_SEFAZ=fora) e apague para ela voltar.
const FLAG_FORA = path.join(os.tmpdir(), '2kstore-sefaz-fora.flag'), sefazFora = () => process.env.MOCK_SEFAZ === 'fora' || fs.existsSync(FLAG_FORA);
const chaveDe = (g, tpEmis) => '23261112345678000199' + g('mod') + g('serie').padStart(3, '0') + g('nNF').padStart(9, '0') + (tpEmis || '1') + '00000001' + '7';
const porta = Number(process.env.ACBR_PORTA || 3434);
let leituras = 0;
net.createServer(s => {
 s.write('ACBrMonitor MOCK\x03');
 let b = '';
 s.on('data', d => {
  b += d.toString('latin1'); if (!b.includes('\r\n.\r\n')) return;
  const cmd = b.split('\r\n.\r\n')[0]; b = '';
  let r;
  if (/^NFe\.StatusServico/i.test(cmd)) r = sefazFora() ? 'ERRO: Erro Interno: 12002 - Tempo limite da operação foi atingido' : 'OK: \n[STATUS]\nVersao=4.00\ntpAmb=2\nCStat=107\nXMotivo=Servico em Operacao\ncUF=23';
  else if (/^NFe\.CriarEnviarNFe/i.test(cmd)) {
   const f = (cmd.match(/"([^"]+)"/) || [])[1], ini = fs.readFileSync(f, 'latin1'), g = k => (ini.match(new RegExp('^' + k + '=(.*)$', 'm')) || [, ''])[1].trim();
   if (sefazFora()) r = 'ERRO: Erro Interno: 12002 - Tempo limite da operação foi atingido (WebService NFeAutorizacao)';
   else if (/REJEITAR/.test(ini)) r = 'OK: \n[RETORNO]\nCStat=539\nXMotivo=Rejeicao: Duplicidade de NF-e';
   else { const ch = '23261112345678000199' + g('mod') + g('serie').padStart(3, '0') + g('nNF').padStart(9, '0') + '1' + '00000001' + '7'; r = `OK: \n[RETORNO]\nVersao=4.00\ntpAmb=2\nCStat=104\nXMotivo=Lote processado\n[NFe${g('mod')}${g('serie').padStart(3, '0')}${g('nNF').padStart(9, '0')}]\nCStat=100\nXMotivo=Autorizado o uso da NF-e\nChNFe=${ch}\nNProt=123456789012345\ndhRecbto=${new Date().toISOString()}\nArquivo=C:\\ACBr\\${ch}-nfe.xml\nXML=<NFe><infNFe Id="NFe${ch}"/></NFe>`; }
  } else if (/^NFe\.CriarNFe/i.test(cmd)) { // contingência: só cria e assina
   const f = (cmd.match(/"([^"]+)"/) || [])[1], ini = fs.readFileSync(f, 'latin1'), g = k => (ini.match(new RegExp('^' + k + '=(.*)$', 'm')) || [, ''])[1].trim(), ch = chaveDe(g, g('tpEmis'));
   const arq = path.join(os.tmpdir(), ch + '-nfe.xml'); fs.writeFileSync(arq, `<NFe><infNFe Id="NFe${ch}"><ide><tpEmis>${g('tpEmis')}</tpEmis><dhCont>${g('dhCont')}</dhCont></ide></infNFe></NFe>`);
   r = `OK: ${arq}\n<NFe><infNFe Id="NFe${ch}"><ide><tpEmis>${g('tpEmis')}</tpEmis></ide></infNFe></NFe>`;
  } else if (/^NFe\.EnviarNFe/i.test(cmd)) {
   const f = (cmd.match(/"([^"]+)"/) || [])[1] || '', ch = (f.match(/(\d{44})/) || [, ''])[1];
   r = sefazFora() ? 'ERRO: Erro Interno: 12002 - Tempo limite da operação foi atingido' : `OK: \n[RETORNO]\nCStat=104\nXMotivo=Lote processado\n[NFe${ch.slice(20, 34)}]\nCStat=100\nXMotivo=Autorizado o uso da NF-e\nChNFe=${ch}\nNProt=135000000000777\nArquivo=${f}`;
  } else if (/^NFe\.ImprimirDANFEPDF/i.test(cmd)) { const p = require('path').join(require('os').tmpdir(), `danfe-${Date.now()}.pdf`); fs.writeFileSync(p, '%PDF-1.4\n% DANFE simulado\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF'); r = 'OK: Arquivo criado em: ' + p; }
  else if (/^NFe\.ImprimirDANFE/i.test(cmd)) r = 'OK: DANFE impresso';
  else if (/^NFe\.InutilizarNFe/i.test(cmd)) r = 'OK: \n[INUTILIZACAO]\nCStat=102\nXMotivo=Inutilizacao de numero homologado\nNProt=123260000000999';
  else if (/^NFe\.CancelarNFe/i.test(cmd)) r = 'OK: \n[CANCELAMENTO]\nCStat=135\nXMotivo=Evento registrado e vinculado a NF-e\nNProt=999999999999999';
  else if (/^NFe\.ConsultarNFe/i.test(cmd)) r = 'OK: \n[CONSULTA]\nCStat=100\nXMotivo=Autorizado o uso da NF-e';
  else if (/^NFe\.CertificadoDataVenc/i.test(cmd)) r = 'OK: 03/12/2026';
  else if (/^NFe\.DistribuicaoDFePorChave/i.test(cmd)) { // depois da ciência: XML completo guardado pelo ACBr
   const ch = (/"(\d{44})"/.exec(cmd) || [])[1] || '23261100000000000191550010000001231000000011', arq = require('path').join(require('os').tmpdir(), ch + '-procNFe.xml');
   require('fs').writeFileSync(arq, `<?xml version="1.0" encoding="UTF-8"?><nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe${ch}" versao="4.00"><ide><nNF>123</nNF><serie>1</serie><dhEmi>2026-11-20T10:00:00-03:00</dhEmi></ide><emit><CNPJ>00000000000191</CNPJ><xNome>Fornecedor Alfa Ltda</xNome></emit><det nItem="1"><prod><cProd>A1</cProd><cEAN>7891000100103</cEAN><xProd>LENCOL CASAL 150 FIOS</xProd><NCM>63022100</NCM><CFOP>6102</CFOP><uCom>UN</uCom><qCom>10.0000</qCom><vProd>500.00</vProd></prod></det><det nItem="2"><prod><cProd>A2</cProd><cEAN>SEM GTIN</cEAN><xProd>FRONHA AVULSA</xProd><NCM>63022100</NCM><CFOP>6102</CFOP><uCom>UN</uCom><qCom>20.0000</qCom><vProd>200.00</vProd></prod></det><total><ICMSTot><vNF>700.00</vNF></ICMSTot></total><cobr><dup><nDup>001</nDup><dVenc>2026-12-20</dVenc><vDup>700.00</vDup></dup></cobr></infNFe></NFe></nfeProc>`);
   r = `OK: \n[DistribuicaoDFe]\nCStat=138\nXMotivo=Documento localizado\n[ProcNFe001]\nNSU=000000000000001\nchNFe=${ch}\nCNPJCPF=00000000000191\nxNome=Fornecedor Alfa Ltda\ndhEmi=2026-11-20T10:00:00-03:00\nvNF=700.00\ncSitNFe=1\nArquivo=${arq}`; }
  else if (/^NFe\.DistribuicaoDFe/i.test(cmd)) r = /"0"\)?$/.test(cmd) || /PorChave/i.test(cmd) ? 'OK: \n[DistribuicaoDFe]\nCStat=138\nXMotivo=Documento localizado\nultNSU=000000000000002\nmaxNSU=000000000000002\n[ResNFe001]\nNSU=000000000000001\nchNFe=23261100000000000191550010000001231000000011\nCNPJCPF=00000000000191\nxNome=Fornecedor Alfa Ltda\ndhEmi=2026-11-20T10:00:00-03:00\nvNF=1234.56\ncSitNFe=1\n[ResNFe002]\nNSU=000000000000002\nchNFe=23261100000000000272550010000004561000000022\nCNPJCPF=00000000000272\nxNome=Distribuidora Beta SA\ndhEmi=2026-11-22T15:30:00-03:00\nvNF=789.00\ncSitNFe=1' : 'OK: \n[DistribuicaoDFe]\nCStat=137\nXMotivo=Nenhum documento localizado\nultNSU=000000000000002\nmaxNSU=000000000000002';
  else if (/^NFe\.EnviarEvento/i.test(cmd)) r = 'OK: \n[EVENTO001]\nCStat=135\nXMotivo=Evento registrado e vinculado a NF-e\nNProt=891260000000001';
  else if (/^NFSe\.CriarEnviarRPS/i.test(cmd)) r = /ERRO_TESTE/.test(cmd) ? 'ERRO: [Erro1] Codigo=E160 Descricao=Prestador nao autorizado' : 'OK: \n[NFSe]\nNumeroNFSe=1234\nCodigoVerificacao=ABCD1234\nLink=https://nfse.exemplo.gov.br/consulta/ABCD1234\nSituacao=Normal';
  else if (/^NFSe\.CancelarNFSe/i.test(cmd)) r = 'OK: \n[CANCELAMENTO]\nSituacao=Cancelada';
  else if (/^MDFe\.CriarEnviarMDFe/i.test(cmd)) r = 'OK: \n[RETORNO]\nCStat=100\nXMotivo=Autorizado o uso do MDF-e\nChave=23261112345678000199580010000000011000000019\nNProt=923260000000001';
  else if (/^MDFe\.EnviarEvento/i.test(cmd)) r = 'OK: \n[EVENTO001]\nCStat=135\nXMotivo=Evento registrado e vinculado ao MDF-e\nNProt=958260000000002';
  else if (/^MDFe\.(Encerrar|Cancelar)MDFe/i.test(cmd)) r = 'OK: \n[EVENTO]\nCStat=135\nXMotivo=Evento registrado e vinculado ao MDF-e';
  else if (/^BAL\.LePeso/i.test(cmd)) { // MOCK_PESO=1.234 fixa o peso; -1 instável, -2 negativo, -9 sem resposta, -10 sobrepeso
   const fixo = process.env.MOCK_PESO, v = fixo !== undefined ? Number(fixo) : [0.352, 1.105, 0.789][leituras++ % 3];
   r = 'OK: ' + (v < 0 ? String(v) : v.toFixed(3).replace('.', ','));
  }
  else r = 'ERRO: Comando inválido (' + cmd.slice(0, 30) + ')';
  s.write(r + '\x03');
 });
}).listen(porta, '127.0.0.1', () => console.log('ACBrMonitor MOCK na porta ' + porta));
