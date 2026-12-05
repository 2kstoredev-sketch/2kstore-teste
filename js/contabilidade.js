'use strict';
// Notas fiscais › Envio para a contabilidade. Junta num pacote .zip, por mês, os XML de NFC-e, NF-e (saída e entrada), cancelamentos
// e MDF-e, organizados em pastas com o nome da loja, mais o relatório do mês (PDF e planilha com a marca K'INFOR): o que foi emitido em
// cupom fiscal, NF-e, MDF-e e NFS-e, o que foi vendido sem nota e o total geral por forma de pagamento.
// O envio pode ser automático todo mês num dia escolhido (por e-mail e/ou WhatsApp do contador, pelo 2K Service) e também manual.
const CONTAB_CHAVE = '2kstore.cfg.contabilidade';
const contabCfg = () => ({ativo:false, dia:5, email:'', whatsapp:'', escritorio:'', nfce:true, nfe:true, entrada:true, cancel:true, mdfe:true, pdf:true, xlsx:true, ...armazem.ler(CONTAB_CHAVE, {})});
const tabEnvioContab = () => tabela('envioContabil');
const mesAnterior = (d = new Date()) => { const x = new Date(d.getFullYear(), d.getMonth() - 1, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; };
const nomeMes = m => { const [a, mm] = m.split('-'); return `${['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][Number(mm) - 1]} de ${a}`; };
const limpaNomeArq = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 .\-]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Loja';
const noMes = (iso, m) => !!iso && diaDe(iso).slice(0, 7) === m;

// ---------- .zip (compactado com deflate do próprio navegador) ----------
// crc32 e baixarBlob vêm de relatorios.js (os mesmos do Excel e dos relatórios).
async function zipCriar(arquivos) {
 const enc = new TextEncoder(), u16 = v => [v & 255, (v >>> 8) & 255], u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
 const agora = new Date(), hora = (agora.getHours() << 11) | (agora.getMinutes() << 5) | (agora.getSeconds() >> 1), data = ((agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate();
 const blocos = [], dir = []; let desloc = 0;
 for (const a of arquivos) {
  const nome = enc.encode(a.nome), dados = a.dados instanceof Uint8Array ? a.dados : a.dados instanceof Blob ? new Uint8Array(await a.dados.arrayBuffer()) : enc.encode(String(a.dados)), crc = crc32(dados);
  let comp = dados, metodo = 0;
  if (typeof CompressionStream !== 'undefined' && dados.length > 64) { const z = new Uint8Array(await new Response(new Blob([dados]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); if (z.length < dados.length) { comp = z; metodo = 8; } }
  const lh = new Uint8Array([0x50, 0x4b, 3, 4, ...u16(20), ...u16(0x0800), ...u16(metodo), ...u16(hora), ...u16(data), ...u32(crc), ...u32(comp.length), ...u32(dados.length), ...u16(nome.length), ...u16(0)]);
  blocos.push(lh, nome, comp);
  dir.push(new Uint8Array([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(metodo), ...u16(hora), ...u16(data), ...u32(crc), ...u32(comp.length), ...u32(dados.length), ...u16(nome.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(desloc)]), nome);
  desloc += lh.length + nome.length + comp.length;
 }
 const tamDir = dir.reduce((s, b) => s + b.length, 0), n = arquivos.length;
 return new Blob([...blocos, ...dir, new Uint8Array([0x50, 0x4b, 5, 6, ...u16(0), ...u16(0), ...u16(n), ...u16(n), ...u32(tamDir), ...u32(desloc), ...u16(0)])], {type:'application/zip'});
}

// ---------- dados do mês ----------
function dadosContabilidade(mes, cfg = contabCfg()) {
 const notas = tabela('notasFiscais').todos().filter(n => noMes(n.emissao, mes) && ['autorizada', 'cancelada', 'contingencia'].includes(n.status));
 const porModelo = mod => notas.filter(n => Number(n.modelo) === mod);
 const entradas = tabela('notasEntrada').todos().filter(n => noMes(n.importadaEm || n.criadoEm || (n.emissao ? n.emissao + 'T12:00:00' : ''), mes) || (!n.importadaEm && noMes(n.emissao ? n.emissao + 'T12:00:00' : '', mes)));
 const mdfes = (typeof tabMdfe === 'function' ? tabMdfe().todos() : tabela('mdfe').todos()).filter(m => m.status === 'autorizado' && noMes(m.emitidoEm || m.criadoEm, mes));
 const nfses = tabela('nfse').todos().filter(n => n.status === 'emitida' && noMes(n.emitidaEm || n.atualizadoEm || n.criadoEm, mes));
 const vendas = tabela('vendas').todos().filter(v => noMes(v.data, mes) && v.status !== 'cancelada');
 const autorizadas = new Set(notas.filter(n => n.status !== 'cancelada').map(n => n.id));
 const fiscal = v => v.fiscal === 'autorizada' || v.fiscal === 'contingencia' || (v.notaId && autorizadas.has(v.notaId));
 const naoFiscais = vendas.filter(v => !fiscal(v));
 const formas = new Map(); for (const v of vendas) { for (const p of v.pagamentos ?? []) { const f = formas.get(p.forma) ?? {forma:p.forma, q:0, total:0}; f.q++; f.total += p.valor || 0; formas.set(p.forma, f); } }
 const soma = l => l.reduce((t, n) => t + (n.total || n.valor || 0), 0);
 return {mes, notas, nfce:porModelo(65), nfe:porModelo(55), entradas, mdfes, nfses, vendas, naoFiscais, soma,
  formas:[...formas.values()].sort((a, b) => b.total - a.total), totalVendas:vendas.reduce((t, v) => t + (v.total || 0), 0)};
}
function relatoriosContabilidade(d) {
 const l = DOC.loja() || {}, aut = x => x.filter(n => n.status !== 'cancelada'), canc = x => x.filter(n => n.status === 'cancelada'), q = x => x.length;
 const linhas = [], sec = t => linhas.push([`— ${t} —`, null, null]), lin = (a, n, v) => linhas.push([a, n, v]);
 sec('Cupom fiscal (NFC-e)'); lin('Autorizadas', q(aut(d.nfce)), d.soma(aut(d.nfce))); lin('Canceladas', q(canc(d.nfce)), d.soma(canc(d.nfce)));
 sec('NF-e de saída'); lin('Autorizadas', q(aut(d.nfe)), d.soma(aut(d.nfe))); lin('Canceladas', q(canc(d.nfe)), d.soma(canc(d.nfe)));
 sec('NF-e de entrada (compras)'); lin('Notas importadas', q(d.entradas), d.soma(d.entradas));
 sec('MDF-e'); lin('Manifestos autorizados', q(d.mdfes), null);
 if (d.nfses.length) { sec('NFS-e (serviços)'); lin('Notas de serviço emitidas', q(d.nfses), d.nfses.reduce((t, n) => t + (n.valor || 0), 0)); }
 sec('Vendas'); lin('Vendas com documento fiscal', d.vendas.length - d.naoFiscais.length, d.totalVendas - d.naoFiscais.reduce((t, v) => t + (v.total || 0), 0)); lin('Vendas sem documento fiscal (não fiscal)', d.naoFiscais.length, d.naoFiscais.reduce((t, v) => t + (v.total || 0), 0)); lin('Total geral de vendas', d.vendas.length, d.totalVendas);
 sec('Total geral por forma de pagamento'); for (const f of d.formas) lin(f.forma, f.q, f.total); lin('Total', d.formas.reduce((t, f) => t + f.q, 0), d.formas.reduce((t, f) => t + f.total, 0));
 const sub = `${l.razao || l.nome || ''}${l.cnpj ? ' · CNPJ ' + docFmt(l.cnpj) : ''} · ${nomeMes(d.mes)}`;
 const resumo = {titulo:'Relatório fiscal do mês para a contabilidade', arquivo:'relatorio-contabil', subtitulo:sub, colunas:[{t:'Descrição'}, {t:'Quantidade', tipo:'num'}, {t:'Valor', tipo:'moeda'}], linhas,
  graficos:d.formas.length ? [{tipo:'pizza', titulo:'Vendas por forma de pagamento', rotulos:d.formas.slice(0, 8).map(f => f.forma), valores:d.formas.slice(0, 8).map(f => f.total), moeda:true}] : []};
 const docs = [...d.nfce.map(n => ['NFC-e', n]), ...d.nfe.map(n => ['NF-e', n])].sort((a, b) => (a[1].emissao || '').localeCompare(b[1].emissao || ''));
 const lista = {titulo:'Documentos fiscais emitidos no mês', arquivo:'documentos-fiscais', subtitulo:sub, colunas:[{t:'Tipo'}, {t:'Número'}, {t:'Série'}, {t:'Emissão'}, {t:'Destinatário'}, {t:'Chave'}, {t:'Situação'}, {t:'Valor', tipo:'moeda'}],
  linhas:[...docs.map(([t, n]) => [t, String(n.numero ?? ''), String(n.serie ?? ''), dataBr(n.emissao), n.destinatario || '', n.chave || '', n.status === 'cancelada' ? 'Cancelada' : n.status === 'contingencia' ? 'Contingência' : 'Autorizada', n.total || 0]),
   ...d.entradas.map(n => ['NF-e entrada', String(n.numero ?? ''), String(n.serie ?? ''), dataBr(n.emissao), n.fornecedor || '', n.chave || '', 'Importada', n.total || 0]),
   ...d.mdfes.map(m => ['MDF-e', String(m.numero ?? ''), String(m.serie ?? ''), dataBr(m.emitidoEm || m.criadoEm), '', m.chave || '', 'Autorizado', null])]};
 return {resumo, lista};
}
// Monta o .zip: <Loja - CNPJ - AAAA-MM>/NFC-e/Autorizadas, NFC-e/Canceladas, NF-e/..., NF-e de entrada, MDF-e, relatórios.
async function pacoteContabilidade(mes, cfg = contabCfg()) {
 const d = dadosContabilidade(mes, cfg), l = DOC.loja() || {}, raiz = `${limpaNomeArq(l.razao || l.nome)}${l.cnpj ? ' - ' + soDigitos(l.cnpj) : ''} - ${mes}`, arqs = [], faltando = [];
 const xmlDe = (pasta, n, sufixo) => { if (n.xml) arqs.push({nome:`${raiz}/${pasta}/${n.chave || n.id}-${sufixo}.xml`, dados:n.xml}); else faltando.push(`${pasta}: ${n.numero ?? n.chave ?? n.id}`); };
 for (const [mod, nome, lig] of [[d.nfce, 'NFC-e', cfg.nfce], [d.nfe, 'NF-e', cfg.nfe]]) {
  if (!lig) continue;
  for (const n of mod) {
   if (n.status === 'cancelada') { if (!cfg.cancel) continue; xmlDe(`${nome}/Canceladas`, n, nome === 'NFC-e' ? 'nfce' : 'nfe'); if (n.xmlCancelamento) arqs.push({nome:`${raiz}/${nome}/Canceladas/${n.chave || n.id}-cancelamento.xml`, dados:n.xmlCancelamento}); }
   else xmlDe(`${nome}/${n.status === 'contingencia' ? 'Contingência' : 'Autorizadas'}`, n, nome === 'NFC-e' ? 'nfce' : 'nfe');
  }
 }
 if (cfg.entrada) for (const n of d.entradas) xmlDe('NF-e de entrada', n, 'nfe');
 if (cfg.mdfe) for (const m of d.mdfes) xmlDe('MDF-e', m, 'mdfe');
 const r = relatoriosContabilidade(d);
 if (cfg.pdf) { arqs.push({nome:`${raiz}/Relatorio do mes - ${mes}.pdf`, dados:relatorioPdf(r.resumo)}); arqs.push({nome:`${raiz}/Documentos emitidos - ${mes}.pdf`, dados:relatorioPdf(r.lista)}); }
 if (cfg.xlsx) { arqs.push({nome:`${raiz}/Relatorio do mes - ${mes}.xlsx`, dados:relatorioXlsx(r.resumo)}); arqs.push({nome:`${raiz}/Documentos emitidos - ${mes}.xlsx`, dados:relatorioXlsx(r.lista)}); }
 if (faltando.length) arqs.push({nome:`${raiz}/LEIA-ME - documentos sem XML.txt`, dados:`Estes documentos do mês não têm o XML guardado no sistema (emitidos antes da versão que passou a guardar, ou em outro computador sem sincronizar). Baixe-os no portal da SEFAZ ou no programa do ACBr:\r\n\r\n${faltando.join('\r\n')}\r\n`});
 const aut = x => x.filter(n => n.status !== 'cancelada'), canc = x => x.length - aut(x).length, [ano, mm] = mes.split('-').map(Number), ultimo = new Date(ano, mm, 0).getDate();
 const razao = l.razao || l.nome || '', pastas = [cfg.nfce && '• NFC-e/ — cupons fiscais (Autorizadas, Contingência e Canceladas, com o XML do evento de cancelamento)', cfg.nfe && '• NF-e/ — notas de saída modelo 55, separadas do mesmo jeito',
  cfg.entrada && '• NF-e de entrada/ — notas de compra dos fornecedores', cfg.mdfe && '• MDF-e/ — manifestos de transporte', cfg.pdf && '• Relatório do mês e Documentos emitidos (PDF) — totais por tipo de documento e por forma de pagamento',
  cfg.xlsx && '• As mesmas planilhas em Excel (.xlsx), para conferência e importação'].filter(Boolean);
 const texto = [
  `Prezado(a)${cfg.escritorio ? ' ' + cfg.escritorio : ' contador(a)'},`, '',
  `Segue o pacote fiscal mensal da empresa abaixo, para a escrituração e a apuração dos impostos.`, '',
  `*Empresa:* ${razao}${l.fantasia && l.fantasia !== razao ? ` (${l.fantasia})` : ''}`, l.cnpj ? `*CNPJ:* ${docFmt(l.cnpj)}` : '', l.ie ? `*Inscrição estadual:* ${l.ie}` : '',
  l.cidade ? `*Cidade:* ${l.cidade}${l.uf ? '/' + l.uf : ''}` : '',
  `*Mês de referência:* ${nomeMes(mes)} (01/${String(mm).padStart(2, '0')}/${ano} a ${ultimo}/${String(mm).padStart(2, '0')}/${ano})`, '',
  '*Resumo do mês*',
  `• NFC-e: ${aut(d.nfce).length} autorizada(s), ${brl(d.soma(aut(d.nfce)))} · ${canc(d.nfce)} cancelada(s)`,
  `• NF-e de saída: ${aut(d.nfe).length} autorizada(s), ${brl(d.soma(aut(d.nfe)))} · ${canc(d.nfe)} cancelada(s)`,
  `• NF-e de entrada: ${d.entradas.length}, ${brl(d.soma(d.entradas))}`, `• MDF-e: ${d.mdfes.length}`,
  `• Vendas sem documento fiscal: ${d.naoFiscais.length}, ${brl(d.naoFiscais.reduce((t, v) => t + (v.total || 0), 0))}`,
  `*• Total geral de vendas: ${brl(d.totalVendas)}*`, '',
  `*O que vai em anexo:* o arquivo ${raiz}.zip com ${arqs.filter(a => a.nome.endsWith('.xml')).length} XML, organizado assim:`, ...pastas, '',
  faltando.length ? `*Atenção:* ${faltando.length} documento(s) do mês não têm o XML no sistema. A lista está no arquivo "LEIA-ME - documentos sem XML" dentro do pacote; eles podem ser baixados no portal da SEFAZ.\n` : '',
  `Qualquer dúvida ou documento que faltar, é só responder${l.telefone || l.email ? ' ou falar com a loja: ' + [l.telefone, l.email].filter(Boolean).join(' · ') : ' esta mensagem'}.`, '',
  'Atenciosamente,', razao, '', '_Envio automático do sistema 2kStore · K\'INFOR_'
 ].filter((x, k, a) => x !== '' || a[k - 1] !== '').join('\n');
 arqs.push({nome:`${raiz}/LEIA-ME.txt`, dados:texto.replace(/\*/g, '').replace(/_/g, '').replace(/\n/g, '\r\n') + '\r\n'});
 const zip = await zipCriar(arqs);
 return {zip, nome:`${raiz}.zip`, texto, dados:d, faltando, qtdXml:arqs.filter(a => a.nome.endsWith('.xml')).length};
}
async function enviarContabilidade(mes, {manual = false} = {}) {
 const cfg = contabCfg(), para = cfg.email.split(/[\s,;]+/).filter(x => /@/.test(x)), numeros = cfg.whatsapp.split(/[,;\n]+/).map(x => x.replace(/\D/g, '')).filter(x => x.length >= 10);
 if (!para.length && !numeros.length) throw new ErroOperacao('Informe o e-mail ou o WhatsApp da contabilidade.', 'Preencha em Notas fiscais › Envio para a contabilidade.');
 const p = await pacoteContabilidade(mes, cfg), l = DOC.loja() || {};
 if (p.zip.size > 18e6) throw new ErroOperacao(`O pacote de ${nomeMes(mes)} tem ${fmtNum(p.zip.size / 1e6, 1)} MB, grande demais para e-mail.`, 'Use “Baixar o pacote” e envie por um link (Google Drive, WeTransfer).');
 tabEnvioContab().salvar({id:mes, mes, status:'enviando', em:new Date().toISOString(), por:typeof svcNomeEstacao === 'function' ? svcNomeEstacao() : ''});
 try {
  const x = await svcChamar('/avisos/documento', {corpo:{id:'contabil-' + mes, titulo:`XML e relatório fiscal de ${nomeMes(mes)} - ${l.razao || l.nome || ''}${l.cnpj ? ' - CNPJ ' + docFmt(l.cnpj) : ''}`.trim(), texto:p.texto, anexos:[{nome:p.nome, tipo:'application/zip', base64:await blobBase64(p.zip)}],
   canais:{email:!!para.length, whatsapp:!!numeros.length}, para, numeros, grande:true}, tempoMs:180000});
  if (x && x.ok === false) throw new Error(x.erro || 'O serviço não aceitou o envio.');
  const ok = (x.enviados || []).length > 0 || (x.naFila || []).length > 0;
  tabEnvioContab().salvar({id:mes, status:ok ? ((x.naFila || []).length && !(x.enviados || []).length ? 'na fila' : 'enviado') : 'erro', enviadoEm:new Date().toISOString(), canais:x.enviados || [], naFila:x.naFila || [], semConfig:x.semConfig || [], erro:x.erro || '', xml:p.qtdXml, tamanho:p.zip.size, manual});
  auditar('fiscal', 'Pacote fiscal enviado à contabilidade', `${nomeMes(mes)} · ${p.qtdXml} XML · ${[...(x.enviados || []), ...(x.naFila || []).map(c => c + ' (na fila)')].join(', ')}`);
  if (!ok) throw new ErroOperacao('O 2K Service não tem e-mail nem WhatsApp configurado para enviar.', 'Configure em Integrações › 2K Service › Avisos ao dono (conta de e-mail e/ou WhatsApp).');
  return x;
 } catch (e) { tabEnvioContab().salvar({id:mes, status:'erro', erro:e.message, em:new Date().toISOString()}); throw e; }
}
// Envio automático: no dia escolhido (ou depois, se o computador estava desligado), manda o mês anterior uma vez só.
// O registro fica numa tabela sincronizada, então só um computador da loja envia.
async function verificarEnvioContabil() {
 const cfg = contabCfg(); if (!cfg.ativo || typeof svcCfg !== 'function' || !svcCfg().url) return;
 const hoje_ = new Date(); if (hoje_.getDate() < Math.max(1, Math.min(28, Number(cfg.dia) || 5))) return;
 const mes = mesAnterior(hoje_), r = tabEnvioContab().porId(mes);
 if (r && ['enviado', 'na fila'].includes(r.status)) return;
 if (r && r.status === 'enviando' && Date.now() - Date.parse(r.em) < 30 * 60000) return;
 if (r && r.status === 'erro' && Date.now() - Date.parse(r.em) < 3 * 3600e3) return; // tenta de novo a cada 3 horas
 try { await enviarContabilidade(mes); } catch (e) { logErros.gravar('contabilidade', e.message, e.stack); }
}
setTimeout(() => verificarEnvioContabil().catch(() => {}), 25000); setInterval(() => verificarEnvioContabil().catch(() => {}), 3600e3);

// ---------- tela ----------
function telaContabilidade() {
 const c = contabCfg(), envios = tabEnvioContab().todos().sort((a, b) => b.mes.localeCompare(a.mes)).slice(0, 12), mesSel = el('ctMes')?.value || mesAnterior();
 const chk = (k, r) => `<label class="chave"><input type="checkbox" data-ct="${k}" ${c[k] ? 'checked' : ''}><span class="trilho"></span><span>${r}</span></label>`;
 tela.innerHTML = cabecalho(ic.notas, [['Notas fiscais', '#notas-fiscais'], ['Envio para a contabilidade']]) + `
 <p class="muted">Junta num pacote (.zip) os XML do mês, organizados em pastas com o nome da loja, e o relatório fiscal do mês (PDF e planilha). Pode ir sozinho todo mês para a contabilidade, por e-mail e/ou WhatsApp, pelo 2K Service.</p>
 <div class="bloco"><h3>Contabilidade</h3><div class="campos">
  <label>Escritório / contador<input id="ctEsc" value="${esc(c.escritorio)}" maxlength="80"></label>
  <label>E-mail(s) da contabilidade<input id="ctEmail" value="${esc(c.email)}" placeholder="contador@escritorio.com.br" maxlength="200"></label>
  <label>WhatsApp da contabilidade (com DDD, opcional)<input id="ctZap" value="${esc(c.whatsapp)}" inputmode="tel" maxlength="60"></label></div></div>
 <div class="bloco"><h3>Envio automático</h3><div class="campos">
  ${chk('ativo', '<b>Enviar sozinho todo mês</b> o pacote do mês anterior')}
  <label>Dia do mês<select id="ctDia">${Array.from({length:28}, (_, i) => i + 1).map(n => `<option ${Number(c.dia) === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <p class="muted larga">No dia escolhido (ou no primeiro dia em que a 2kStore abrir depois dele), o pacote do mês anterior é montado e enviado uma vez só. Precisa do 2K Service ligado, com a conta de e-mail ou WhatsApp configurada em Integrações › 2K Service › Avisos ao dono.</p></div></div>
 <div class="bloco"><h3>O que vai no pacote</h3><div class="campos">
  ${chk('nfce', 'XML das NFC-e (cupom fiscal)')}${chk('nfe', 'XML das NF-e de saída')}${chk('cancel', 'XML das notas canceladas e dos eventos de cancelamento')}${chk('entrada', 'XML das NF-e de entrada (compras)')}${chk('mdfe', 'XML dos MDF-e')}
  ${chk('pdf', 'Relatórios em PDF')}${chk('xlsx', 'Relatórios em planilha do Excel')}</div></div>
 <div class="acoes"><button class="botao primario" id="ctSalvar" type="button">Salvar</button></div>
 <div class="bloco"><h3>Gerar agora</h3><div class="campos"><label>Mês<input type="month" id="ctMes" value="${esc(mesSel)}"></label></div>
  <div class="acoes"><button class="botao" id="ctBaixar" type="button">Baixar o pacote (.zip)</button> <button class="botao" id="ctVer" type="button">Ver o relatório do mês</button> <button class="botao" id="ctEnviar" type="button">Enviar agora para a contabilidade</button></div><p id="ctMsg" class="muted"></p></div>
 <div class="bloco"><h3>Envios</h3>${envios.length ? `<div class="tabela-area"><table><thead><tr><th>Mês</th><th>Situação</th><th>Quando</th><th>Por</th><th>Canais</th><th class="num">XML</th></tr></thead><tbody>${envios.map(e => `<tr><td>${esc(nomeMes(e.mes))}</td><td>${esc(e.status)}${e.erro ? ` <small class="erro">${esc(e.erro)}</small>` : ''}</td><td>${dataHoraBr(e.enviadoEm || e.em)}</td><td>${esc(e.por || '')}${e.manual ? ' (manual)' : ''}</td><td>${esc([...(e.canais || []), ...(e.naFila || []).map(x => x + ' (fila)')].join(', '))}</td><td class="num">${e.xml ?? ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nenhum envio ainda.</p>'}</div>`;
 const msg = t => { el('ctMsg').textContent = t; };
 el('ctSalvar').onclick = () => { const n = {...contabCfg(), escritorio:el('ctEsc').value.trim(), email:el('ctEmail').value.trim(), whatsapp:el('ctZap').value.trim(), dia:Number(el('ctDia').value)};
  for (const i of tela.querySelectorAll('[data-ct]')) n[i.dataset.ct] = i.checked;
  if (n.ativo && !n.email && !n.whatsapp) { aviso('Para o envio automático, informe o e-mail ou o WhatsApp da contabilidade.', true); return; }
  if (n.email && n.email.split(/[\s,;]+/).filter(Boolean).some(x => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))) { aviso('Confira o e-mail da contabilidade.', true); return; }
  armazem.gravar(CONTAB_CHAVE, n); aviso('Envio para a contabilidade salvo.'); telaContabilidade(); };
 el('ctBaixar').onclick = () => seguro('contabilidade', async () => { msg('Montando o pacote…'); const p = await pacoteContabilidade(el('ctMes').value); baixarBlob(p.zip, p.nome); msg(`Pacote de ${nomeMes(el('ctMes').value)}: ${p.qtdXml} XML · ${fmtNum(p.zip.size / 1024, 0)} KB${p.faltando.length ? ` · ${p.faltando.length} documento(s) sem XML no sistema (lista no LEIA-ME do pacote)` : ''}.`); });
 el('ctVer').onclick = () => seguro('contabilidade', async () => { const r = relatoriosContabilidade(dadosContabilidade(el('ctMes').value)); window.open(URL.createObjectURL(relatorioPdf(r.resumo)), '_blank'); });
 el('ctEnviar').onclick = () => seguro('contabilidade', async () => { const m = el('ctMes').value; if (!await confirmar(`Enviar agora o pacote de ${nomeMes(m)} para a contabilidade?`, {titulo:'Envio para a contabilidade', ok:'Enviar'})) return; msg('Montando e enviando…'); const x = await enviarContabilidade(m, {manual:true}); aviso(`Pacote enviado${(x.naFila || []).length ? ' (parte na fila, sai quando a internet voltar)' : ''}.`); telaContabilidade(); });
}
rota('notas-fiscais/contabilidade', {nome:'Envio para a contabilidade', icone:'exportar', tipo:'custom', pai:'notas-fiscais', tela:telaContabilidade});
if (rotas['notas-fiscais']) { const it = rotas['notas-fiscais'].itens, i = it.indexOf('notas-fiscais/exportacao'); if (i >= 0) it.splice(i, 1, 'notas-fiscais/contabilidade'); else if (!it.includes('notas-fiscais/contabilidade')) it.push('notas-fiscais/contabilidade'); }
