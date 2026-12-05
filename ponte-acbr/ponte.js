'use strict';
// Ponte entre a 2kStore (navegador) e o ACBrMonitor (que assina com o certificado e fala com a SEFAZ).
// O navegador não consegue abrir conexão TCP, então esta ponte recebe HTTP em 127.0.0.1 e repassa ao ACBrMonitor por TCP.
// Sem dependências: só precisa do Node.js 16 ou mais novo.   Uso:  node ponte.js
const http = require('http'), net = require('net'), fs = require('fs'), os = require('os'), path = require('path');
const arq = path.join(__dirname, 'ponte.json');
const padrao = {porta:3535, acbrHost:'127.0.0.1', acbrPorta:3434, token:'', pasta:path.join(os.tmpdir(), '2kstore-notas'), tempoMs:120000};
const cfg = {...padrao, ...(fs.existsSync(arq) ? JSON.parse(fs.readFileSync(arq, 'utf8')) : {}), ...(process.env.PONTE_PORTA ? {porta:Number(process.env.PONTE_PORTA)} : {}), ...(process.env.ACBR_PORTA ? {acbrPorta:Number(process.env.ACBR_PORTA)} : {})};
fs.mkdirSync(cfg.pasta, {recursive:true});
const ETX = '\x03';
const aspas = s => '"' + String(s).replace(/"/g, "'").replace(/[\r\n]+/g, ' ') + '"';
const num = (v, p) => Number.isFinite(Number(v)) ? Number(v) : p;

// Envia um comando ao ACBrMonitor (protocolo TCP: comando, CRLF, ponto, CRLF; resposta termina em ETX).
function comandoAcbr(cmd, tempoMs = cfg.tempoMs) {
 return new Promise((ok, falha) => {
  let buf = '', enviado = false;
  const s = net.createConnection({host:cfg.acbrHost, port:cfg.acbrPorta});
  const fim = (e, r) => { clearTimeout(tm); clearTimeout(arranque); s.destroy(); e ? falha(e) : ok(r); };
  const tm = setTimeout(() => fim(new Error('O ACBrMonitor não respondeu a tempo.')), tempoMs);
  const enviar = () => { if (!enviado) { enviado = true; s.write(cmd + '\r\n.\r\n'); } };
  const arranque = setTimeout(enviar, 1500); // alguns ACBrMonitor mandam uma saudação antes; se não vier, segue
  s.on('connect', () => {});
  s.on('error', e => fim(new Error(e.code === 'ECONNREFUSED' ? 'Não consegui falar com o ACBrMonitor em ' + cfg.acbrHost + ':' + cfg.acbrPorta + '. Ele está aberto e com o TCP/IP ativado?' : e.message)));
  s.on('data', d => {
   buf += d.toString('latin1');
   if (!buf.includes(ETX)) return;
   if (!enviado) { buf = ''; enviar(); return; } // fim da saudação
   fim(null, buf.split(ETX)[0].trim());
  });
 });
}
// Traduz as ações da 2kStore em comandos do ACBrMonitor.
const acoes = {
 status: () => 'NFe.StatusServico',
 consultar: b => `NFe.ConsultarNFe(${aspas(b.chave)})`,
 emitir: b => {
  const nome = path.join(cfg.pasta, `nota-${Date.now()}.ini`);
  fs.writeFileSync(nome, b.ini, 'latin1');
  return `NFe.CriarEnviarNFe(${aspas(nome)},${num(b.lote, 1)},${b.imprimir ? 1 : 0},1)`;
 },
 cancelar: b => `NFe.CancelarNFe(${aspas(b.chave)},${aspas(b.justificativa)},${aspas(b.cnpj)},${num(b.lote, 1)})`,
 certificado: () => 'NFe.CertificadoDataVenc',
 // Balança configurada no próprio ACBrMonitor (aba Balança: modelo, porta, velocidade). Resposta: "OK: 1,234" ou código negativo do ACBrBAL.
 balanca: b => `BAL.LePeso(${Math.min(15000, Math.max(500, num(b.tempoMs, 3000)))})`,
 distribuicao: b => b.chave ? `NFe.DistribuicaoDFePorChaveNFe(${num(b.uf, 23)},${aspas(b.cnpj)},${aspas(b.chave)})` : `NFe.DistribuicaoDFePorUltNSU(${num(b.uf, 23)},${aspas(b.cnpj)},${aspas(b.nsu || '0')})`,
 manifestar: b => {
  const nome = path.join(cfg.pasta, `evento-${Date.now()}.ini`), desc = {'210210':'Ciencia da Operacao', '210200':'Confirmacao da Operacao', '210220':'Desconhecimento da Operacao', '210240':'Operacao nao Realizada'}[b.tipo] || 'Ciencia da Operacao';
  fs.writeFileSync(nome, ['[EVENTO]', 'idLote=1', '[EVENTO001]', `chNFe=${b.chave}`, 'cOrgao=91', `CNPJ=${b.cnpj}`, `dhEvento=${new Date().toISOString()}`, `tpEvento=${b.tipo}`, 'nSeqEvento=1', 'versaoEvento=1.00', `detEvento.descEvento=${desc}`, ...(b.justificativa ? [`detEvento.xJust=${b.justificativa}`] : [])].join('\r\n'), 'latin1');
  return `NFe.EnviarEvento(${aspas(nome)})`;
 },
 mdfe: b => { const nome = path.join(cfg.pasta, `mdfe-${Date.now()}.ini`); fs.writeFileSync(nome, b.ini, 'latin1'); return `MDFe.CriarEnviarMDFe(${aspas(nome)},${num(b.lote, 1)},0)`; },
 mdfeEncerrar: b => `MDFe.EncerrarMDFe(${aspas(b.chave)},${aspas(b.data)},${num(b.uf, 23)},${aspas(b.mun)},${aspas(b.cnpj)})`,
 // Inclusão de condutor no MDF-e (evento 110114): troca ou revezamento de motorista durante a viagem.
 mdfeIncluirCondutor: b => {
  const nome = path.join(cfg.pasta, `mdfe-condutor-${Date.now()}.ini`);
  fs.writeFileSync(nome, ['[EVENTO]', 'idLote=1', '[EVENTO001]', `chMDFe=${b.chave}`, `cOrgao=${num(b.orgao, 23)}`, `CNPJCPF=${b.cnpj}`, `dhEvento=${new Date().toISOString()}`, 'tpEvento=110114', `nSeqEvento=${num(b.seq, 1)}`, 'versaoEvento=3.00', `xNome=${String(b.nome || '').slice(0, 60)}`, `CPF=${String(b.cpf || '').replace(/\D/g, '')}`].join('\r\n'), 'latin1');
  return `MDFe.EnviarEvento(${aspas(nome)})`;
 },
 mdfeCancelar: b => `MDFe.CancelarMDFe(${aspas(b.chave)},${aspas(b.justificativa)},${aspas(b.cnpj)},${num(b.lote, 1)})`,
 // NFS-e: o layout do INI e os comandos dependem do provedor/município configurado no ACBrMonitor (aba NFS-e); confirme na homologação.
 nfseEmitir: b => { const nome = path.join(cfg.pasta, `nfse-${Date.now()}.ini`); fs.writeFileSync(nome, b.ini, 'latin1'); return `NFSe.CriarEnviarRPS(${aspas(nome)},${num(b.lote, 1)},0,0)`; },
 nfseCancelar: b => `NFSe.CancelarNFSe(${aspas(b.numero)},${aspas(b.codigo || '1')},${aspas(b.motivo)},${num(b.lote, 1)},${aspas(b.serie || '1')},${aspas(b.verificacao || '')})`,
 // Carta de correção (evento 110110). Cada CC-e substitui a anterior; nSeqEvento cresce de 1 em 1 (máximo 20).
 cce: b => {
  const nome = path.join(cfg.pasta, `cce-${Date.now()}.ini`), texto = String(b.texto ?? '').replace(/[\r\n]+/g, ' ').slice(0, 1000);
  fs.writeFileSync(nome, ['[EVENTO]', 'idLote=1', '[EVENTO001]', `chNFe=${b.chave}`, `cOrgao=${num(b.orgao, 23)}`, `CNPJ=${b.cnpj}`, `dhEvento=${new Date().toISOString()}`, 'tpEvento=110110', `nSeqEvento=${num(b.seq, 1)}`, 'versaoEvento=1.00', `xCorrecao=${texto}`].join('\r\n'), 'latin1');
  return `NFe.EnviarEvento(${aspas(nome)})`;
 },
 // Contingência offline da NFC-e: cria e assina o XML sem transmitir; depois envia o XML já assinado.
 criar: b => { const nome = path.join(cfg.pasta, `cont-${Date.now()}.ini`); fs.writeFileSync(nome, b.ini, 'latin1'); return `NFe.CriarNFe(${aspas(nome)},1)`; },
 enviarXml: b => { if (!/\.xml$/i.test(String(b.arquivo ?? ''))) throw new Error('Arquivo XML inválido.'); return `NFe.EnviarNFe(${aspas(b.arquivo)},${num(b.lote, 1)},0,0)`; },
 // DANFE/DANFC-e em PDF (para mandar ao cliente): grava o XML guardado no sistema e pede o PDF ao ACBr; a ponte devolve o arquivo.
 pdf: b => { const nome = path.join(cfg.pasta, `pdf-${Date.now()}-${String(b.chave || 'nota').replace(/\D/g, '').slice(0, 44)}.xml`); fs.writeFileSync(nome, String(b.xml || ''), 'utf8'); return `NFe.ImprimirDANFEPDF(${aspas(nome)})`; },
 imprimir: b => { if (!/\.xml$/i.test(String(b.arquivo ?? ''))) throw new Error('Arquivo XML inválido.'); return `NFe.ImprimirDANFE(${aspas(b.arquivo)})`; },
 inutilizar: b => `NFe.InutilizarNFe(${aspas(b.cnpj)},${aspas(b.justificativa)},${num(b.ano, 0)},${num(b.modelo, 55)},${num(b.serie, 1)},${num(b.inicio, 1)},${num(b.fim, 1)})`
};
const cabecalhos = {'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'content-type, x-token', 'Access-Control-Allow-Methods':'POST, GET, OPTIONS', 'Access-Control-Allow-Private-Network':'true'};
const responde = (res, st, obj) => { res.writeHead(st, {...cabecalhos, 'Content-Type':'application/json; charset=utf-8'}); res.end(JSON.stringify(obj)); };
http.createServer((req, res) => {
 if (req.method === 'OPTIONS') { res.writeHead(204, cabecalhos); return res.end(); }
 if (req.method === 'GET') return responde(res, 200, {ok:true, ponte:'2kstore-acbr', versao:'1.0', acbr:`${cfg.acbrHost}:${cfg.acbrPorta}`});
 if (cfg.token && req.headers['x-token'] !== cfg.token) return responde(res, 401, {ok:false, erro:'Token da ponte incorreto.'});
 let corpo = ''; req.on('data', d => { corpo += d; if (corpo.length > 2e6) req.destroy(); });
 req.on('end', async () => {
  try {
   const b = JSON.parse(corpo || '{}'), f = acoes[b.acao];
   // XML completo de uma nota que o ACBr guardou (distribuição de NF-e): só arquivo .xml, só leitura.
   if (b.acao === 'lerXml') { const arq = String(b.arquivo || ''); if (!/\.xml$/i.test(arq) || !fs.existsSync(arq)) return responde(res, 200, {ok:false, erro:'O XML desta nota não foi encontrado no computador do ACBr: ' + arq}); const t = fs.readFileSync(arq); if (t.length > 3e6) return responde(res, 200, {ok:false, erro:'XML grande demais.'}); return responde(res, 200, {ok:true, xml:t.toString(/encoding="ISO-8859-1"/i.test(t.slice(0, 200).toString('latin1')) ? 'latin1' : 'utf8')}); }
   if (!f) return responde(res, 400, {ok:false, erro:'Ação desconhecida: ' + b.acao});
   const comando = f(b), resposta = await comandoAcbr(comando, b.acao === 'balanca' ? 20000 : cfg.tempoMs);
   if (b.acao === 'pdf') { // devolve o PDF gerado pelo ACBr em base64
    const cam = (String(resposta).match(/([A-Za-z]:\\[^\r\n"]+?\.pdf|\/[^\r\n"]+?\.pdf)/i) || [])[1];
    if (/^ERRO/i.test(resposta) || !cam || !fs.existsSync(cam)) return responde(res, 200, {ok:false, erro:'O ACBr não gerou o PDF: ' + String(resposta).slice(0, 200)});
    return responde(res, 200, {ok:true, pdf:fs.readFileSync(cam).toString('base64'), arquivo:path.basename(cam)});
   }
   responde(res, 200, {ok:!/^ERRO/i.test(resposta), resposta});
  } catch (e) { responde(res, 200, {ok:false, erro:e.message}); }
 });
}).listen(cfg.porta, '127.0.0.1', () => console.log(`Ponte 2kStore ⇄ ACBrMonitor ouvindo em http://127.0.0.1:${cfg.porta}  (ACBrMonitor ${cfg.acbrHost}:${cfg.acbrPorta})`));
