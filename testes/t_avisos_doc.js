'use strict';
// Fechamento de caixa enviado aos administradores pelo 2K Service: texto + PDF + planilha no Telegram (sendMessage + sendDocument),
// no WhatsApp (upload da mídia + documento) e no e-mail (anexos); canal sem configuração é ignorado; falha vai para a fila e sai depois.
// Uso: node testes/t_avisos_doc.js
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
let erros = 0; const ok = (c, t) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + t); if (!c) erros++; };
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'avisos-doc-')), chamadas = []; let falharEmail = true;
const srv = http.createServer((req, res) => { const partes = []; req.on('data', d => partes.push(d)); req.on('end', () => { const b = Buffer.concat(partes).toString('latin1'); chamadas.push({url:req.url, b, tipo:req.headers['content-type'] || ''});
 res.setHeader('Content-Type', 'application/json');
 if (req.url.includes('/v3/smtp/email') && falharEmail) { res.statusCode = 500; return res.end('{"message":"fora do ar"}'); }
 if (req.url.endsWith('/media')) return res.end('{"id":"MID' + chamadas.length + '"}');
 res.end('{"ok":true,"messages":[{"id":"x"}]}'); }); });
srv.listen(0, async () => {
 const base = `http://127.0.0.1:${srv.address().port}`;
 const cfg = {ativo:false, loja:'D MAX', telegram:{ativo:false, token:'T', chats:'111, 222', api:base}, whatsapp:{ativo:false, token:'W', telefoneId:'PH', numeros:'5585999990000', api:base}, email:{ativo:false, provedor:'brevo', chave:'K', de:'caixa@loja.com', para:'dono@loja.com, gerente@loja.com', api:base}};
 const av = require('../servico-2k/lib/avisos').criar(cfg, {pasta, log:{erro() {}, info() {}}});
 const pdf = Buffer.from('%PDF-1.4 teste').toString('base64'), xlsx = Buffer.from('PK planilha').toString('base64');
 const doc = {id:'cx1', titulo:'FECHAMENTO DE CAIXA - 29/11/2026 - D MAX RABELO LTDA', texto:'*Fechamento de caixa 1*\nTotal líquido: R$ 1.762,17', anexos:[{nome:'fechamento.pdf', tipo:'application/pdf', base64:pdf}, {nome:'resumo.xlsx', tipo:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', base64:xlsx}], canais:{email:true, telegram:true, whatsapp:true}};
 try {
  const r = await av.documento(doc);
  ok(r.enviados.includes('telegram') && r.enviados.includes('whatsapp') && r.naFila.join() === 'email', 'Telegram e WhatsApp enviados; e-mail fora do ar foi para a fila');
  const tg = chamadas.filter(c => c.url.startsWith('/botT/'));
  ok(tg.filter(c => c.url.endsWith('/sendMessage')).length === 2 && tg.filter(c => c.url.endsWith('/sendDocument')).length === 4 && tg.some(c => c.b.includes('filename="fechamento.pdf"') && c.b.includes('%PDF-1.4')), 'Telegram: mensagem e os 2 arquivos para cada um dos 2 chats');
  const wm = chamadas.filter(c => c.url === '/v21.0/PH/media'), wd = chamadas.filter(c => c.url === '/v21.0/PH/messages' && c.b.includes('"type":"document"'));
  ok(wm.length === 2 && wd.length === 2 && wd[0].b.includes('fechamento.pdf'), 'WhatsApp: sobe os arquivos e manda como documento');
  falharEmail = false; await av.documento({...doc, canais:{email:true}});
  const em = chamadas.filter(c => c.url === '/v3/smtp/email').at(-1), j = JSON.parse(em.b);
  ok(j.subject.startsWith('FECHAMENTO DE CAIXA') && j.to.length === 2 && j.attachment.length === 2 && j.attachment[0].name === 'fechamento.pdf' && j.attachment[0].content === pdf && j.htmlContent.includes('mail autom'), 'e-mail com assunto, 2 destinatários e os anexos');
  const semZap = require('../servico-2k/lib/avisos').criar({...cfg, whatsapp:{}}, {pasta:fs.mkdtempSync(path.join(os.tmpdir(), 'av2-')), log:{erro() {}}});
  const r2 = await semZap.documento({...doc, canais:{whatsapp:true, telegram:true}});
  ok(r2.semConfig.join() === 'whatsapp' && r2.enviados.join() === 'telegram', 'canal sem configuração é avisado e não trava o envio');
  ok(av.estado().docsNaFila === 1, 'o e-mail que falhou continua na fila para reenviar');
 } catch (e) { console.log('ERRO', e); erros++; }
 srv.close(); console.log(erros ? `\n${erros} falha(s)` : '\nOK: fechamento enviado aos administradores (Telegram, WhatsApp, e-mail) com anexos e fila.'); process.exit(erros ? 1 : 0);
});
