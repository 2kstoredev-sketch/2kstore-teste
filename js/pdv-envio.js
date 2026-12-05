// 2KPDV: impressão configurável (sempre / perguntar / não imprimir), envio do comprovante ao cliente
// (WhatsApp, e-mail ou Telegram, com o XML quando a venda tem nota) e NF-e modelo 55 emitida direto do caixa.

// ---------- modo fiscal do caixa ----------
// operador: F6 = só conferência (nada vai à SEFAZ), F7 = NFC-e · fiscal: toda venda emite NFC-e · naoFiscal: F7 desligado.
const MODOS_FISCAIS = [['operador', 'O operador escolhe: F6 só conferência (não fiscal), F7 NFC-e'], ['fiscal', 'Toda venda emite NFC-e (F6 e F7)'], ['naoFiscal', 'Só venda não fiscal (F7 desligado, nada vai à SEFAZ)']];
function modoFiscalPdv() { const v = cfgLer('pdv').modoFiscal; return MODOS_FISCAIS.some(m => m[0] === v) ? v : 'operador'; }

// ---------- impressão ----------
const IMP_MODOS = [['tela', 'Pela caixinha "Imprimir" do pagamento'], ['sempre', 'Sempre imprimir'], ['perguntar', 'Perguntar a cada venda'], ['nao', 'Não imprimir (economiza papel)']];
const IMP_PADRAO = {cupom:'tela', nfce:'tela', nfe:'perguntar'};
const IMP_NOME = {cupom:'o cupom não fiscal (80 mm)', nfce:'o DANFC-e da NFC-e', nfe:'o DANFE da NF-e'};
function modoImpressaoPdv(tipo) { const v = cfgLer('pdv')['imp_' + tipo]; return IMP_MODOS.some(m => m[0] === v) ? v : IMP_PADRAO[tipo]; }
// "Não imprimir" só deixa de imprimir sozinho: a reimpressão continua na Pesquisa de vendas (F12 › 98).
async function deveImprimirPdv(tipo, marcado = true) {
 const m = modoImpressaoPdv(tipo);
 if (m === 'sempre') return true;
 if (m === 'nao') return false;
 if (m === 'perguntar') return !!(await confirmarPdv('Imprimir', `Imprimir ${IMP_NOME[tipo]}?`, 'Sim, imprimir'));
 return !!marcado;
}

// ---------- comprovante para o cliente ----------
const ENVIO_CANAIS = [['whatsapp', 'WhatsApp'], ['email', 'E-mail'], ['telegram', 'Telegram']];
const notaDaVenda = v => { const n = v?.notaId ? tabela('notasFiscais').porId(v.notaId) : null; return n && ['autorizada', 'contingencia'].includes(n.status) ? n : null; };
const nomeDoc = n => n ? `${n.modelo === 55 ? 'NF-e' : 'NFC-e'} nº ${n.numero} (série ${n.serie})` : '';
const fmtCnpjCpf = d => { d = soDigitos(d); return d.length === 14 ? d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5') : d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : d; };
function textoComprovante(v, n = notaDaVenda(v)) {
 const l = cfgLer('loja') || {}, empresa = l.fantasia || l.razao || 'nossa loja', its = (v.itens ?? []).filter(i => !i.cancelado);
 const linhas = its.slice(0, 40).map(i => `• ${fmtNum(i.qtd, i.qtd % 1 ? 3 : 0)} x ${i.descricao} = ${brl(Math.round(i.qtd * i.preco) - Math.round(i.desconto || 0))}`);
 if (its.length > 40) linhas.push(`… e mais ${its.length - 40} item(ns), todos no PDF em anexo.`);
 const pag = (v.pagamentos ?? []).map(p => `${p.tipo || p.forma}: ${brl(p.valor)}`).join(' · ');
 return [
  `Olá${v.clienteNome ? ', ' + v.clienteNome.split(' ')[0] : ''}! Segue o comprovante da sua compra na ${empresa}.`, '',
  `*Empresa:* ${l.razao || empresa}`, l.cnpj ? `*CNPJ:* ${fmtCnpjCpf(l.cnpj)}` : null,
  n ? `*Documento:* ${nomeDoc(n)}` : `*Documento:* comprovante de venda nº ${v.numero} (não fiscal)`,
  n?.chave ? `*Chave de acesso:* ${n.chave.replace(/(\d{4})(?=\d)/g, '$1 ')}` : null,
  `*Data:* ${dataHoraBr(v.data)}`, '',
  '*O que você comprou:*', ...linhas, '',
  `*Total da compra: ${brl(v.total)}*`, pag ? `Pagamento: ${pag}` : null, '',
  n ? 'Em anexo vão o PDF da nota e o arquivo XML. O XML é o documento fiscal oficial: guarde-o. Você pode consultar a nota no site da SEFAZ pela chave de acesso.' : 'Em anexo vai o PDF do comprovante. Este documento não tem valor fiscal.',
  '', 'Obrigado pela preferência!'
 ].filter(x => x !== null).join('\n').replace(/\n{3,}/g, '\n\n');
}
function comprovantePdfVenda(v, n = notaDaVenda(v)) {
 const l = cfgLer('loja') || {};
 return relatorioPdf({titulo:n ? `${n.modelo === 55 ? 'NF-e' : 'NFC-e'} ${n.numero} · venda ${v.numero}` : `Comprovante de venda ${v.numero}`, arquivo:'comprovante-' + v.numero,
  filtros:[['Empresa', l.razao || l.fantasia || ''], ['CNPJ', fmtCnpjCpf(l.cnpj || '')], ['Data', dataHoraBr(v.data)], ...(v.clienteNome || v.clienteDoc ? [['Cliente', [v.clienteNome, fmtCnpjCpf(v.clienteDoc || '')].filter(Boolean).join(' · ')]] : []), ...(n?.chave ? [['Chave', n.chave]] : []), ...(n ? [] : [['Documento', 'sem valor fiscal']])],
  colunas:[{t:'Item'}, {t:'Qtd', tipo:'num'}, {t:'Unitário', tipo:'moeda'}, {t:'Desconto', tipo:'moeda'}, {t:'Total', tipo:'moeda'}],
  linhas:(v.itens ?? []).filter(i => !i.cancelado).map(i => [i.descricao, i.qtd, i.preco, Math.round(i.desconto || 0) || '', Math.round(i.qtd * i.preco) - Math.round(i.desconto || 0)]),
  resumo:[['Total', brl(v.total)], ...(v.pagamentos ?? []).map(p => [p.tipo || p.forma, brl(p.valor)])]});
}
// DANFE/DANFC-e em PDF pelo ACBr (ponte › acao "pdf"). Sem ACBr, cai no comprovante gerado aqui.
async function danfePdfBase64(n) {
 if (!n?.xml || typeof chamarPonte !== 'function') return '';
 try { const j = await chamarPonte({acao:'pdf', xml:n.xml, chave:n.chave}); return j.ok && j.pdf ? j.pdf : ''; } catch { return ''; }
}
const textoBase64 = t => { const b = new TextEncoder().encode(t); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
async function anexosComprovante(v, n = notaDaVenda(v)) {
 const a = [], pdf = n ? await danfePdfBase64(n) : '';
 const nome = n ? `${n.modelo === 55 ? 'NFe' : 'NFCe'}-${n.numero}` : `comprovante-venda-${v.numero}`;
 a.push({nome:nome + '.pdf', tipo:'application/pdf', base64:pdf || await blobBase64(comprovantePdfVenda(v, n))});
 if (n?.xml) a.push({nome:(n.chave || nome) + '-nfe.xml', tipo:'application/xml', base64:textoBase64(n.xml)});
 return a;
}
function contatoCliente(v) {
 const c = (typeof achaClienteDocPdv === 'function' ? achaClienteDocPdv(v.clienteDoc) : null) ?? tabela('pessoas').todos().find(p => v.clienteNome && norm(p.nome) === norm(v.clienteNome));
 return {whatsapp:soDigitos(c?.whatsapp || c?.tel1 || c?.celular || v.entrega?.telefone || ''), email:c?.email || '', telegram:c?.telegram || '', pessoa:c};
}
async function enviarVendaClientePdv(v, {aoFinalizar = false} = {}) {
 const n = notaDaVenda(v), ct = contatoCliente(v), ultimo = pdvPrefs.ler('envioCanal', 'whatsapp');
 const r = await janelaPdv({titulo:aoFinalizar ? 'Enviar o comprovante ao cliente?' : `Enviar a venda ${v.numero} ao cliente`, ok:'Enviar', aviso:(n ? `Vai o PDF da ${nomeDoc(n)} e o XML. ` : 'Vai o PDF do comprovante (não fiscal). ') + 'No Telegram, o cliente precisa ter iniciado conversa com o robô da loja; informe o ID do chat dele.',
  corpo:`<div class="linha"><label>Enviar por<select name="canal">${ENVIO_CANAIS.map(([k, t]) => `<option value="${k}"${k === ultimo ? ' selected' : ''}>${t}</option>`).join('')}</select></label><label style="flex:1">Para<input name="destino" autocomplete="off" autofocus></label></div>
  <label class="chave"><input type="checkbox" name="salvar" checked> Guardar no cadastro do cliente</label><details><summary>Ver o texto que vai junto</summary><pre style="white-space:pre-wrap;font-size:12px;max-height:30vh;overflow:auto">${esc(textoComprovante(v, n))}</pre></details>`,
  aoAbrir(d) { const c = d.querySelector('[name=canal]'), de = d.querySelector('[name=destino]');
   const ph = {whatsapp:'DDD + número, ex.: 85 99999-0000', email:'cliente@email.com', telegram:'ID do chat (o cliente iniciou o robô)'};
   const pre = () => { de.value = ct[c.value] || ''; de.placeholder = ph[c.value]; }; c.onchange = pre; pre(); },
  validar:x => { const t = String(x.destino || '').trim(); if (!t) return 'Informe para onde enviar.';
   if (x.canal === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t)) return 'E-mail inválido.';
   if (x.canal === 'whatsapp' && soDigitos(t).length < 10) return 'Informe o WhatsApp com DDD.'; return ''; }});
 if (!r) return null;
 const destino = r.canal === 'whatsapp' ? (soDigitos(r.destino).length <= 11 ? '55' : '') + soDigitos(r.destino) : r.destino.trim();
 pdvPrefs.gravar('envioCanal', r.canal);
 if (r.salvar && ct.pessoa) tabela('pessoas').salvar({id:ct.pessoa.id, [r.canal === 'whatsapp' ? 'whatsapp' : r.canal]:r.canal === 'whatsapp' ? soDigitos(r.destino) : destino});
 msgPdv('Enviando o comprovante…');
 const l = cfgLer('loja') || {};
 const corpo = {id:`venda-${v.id}-${Date.now()}`, titulo:`${n ? nomeDoc(n) : 'Comprovante de compra'} · ${l.fantasia || l.razao || ''} · ${brl(v.total)}`, texto:textoComprovante(v, n), anexos:await anexosComprovante(v, n), canais:{[r.canal]:true},
  ...(r.canal === 'email' ? {para:[destino]} : r.canal === 'whatsapp' ? {numeros:[destino]} : {chats:[destino]})};
 let res;
 try { res = await svcChamar('/avisos/documento', {corpo, tempoMs:60000}); }
 catch (e) { msgPdv('Comprovante não enviado: ' + e.message, true); return null; }
 const nomeCanal = ENVIO_CANAIS.find(c => c[0] === r.canal)[1];
 tabela('vendas').salvar({id:v.id, envios:[...(v.envios ?? []), {canal:r.canal, destino, em:new Date().toISOString(), fila:!!res?.naFila?.length}]});
 if (res?.semConfig?.includes(r.canal)) msgPdv(`${nomeCanal} não está configurado no 2K Service (Configurações › Avisos).`, true);
 else if (res?.naFila?.length) msgPdv(`${nomeCanal}: não saiu agora (${res.erro || 'sem conexão'}). Ficou na fila e o 2K Service tenta de novo.`, true);
 else msgPdv(`Comprovante da venda ${v.numero} enviado por ${nomeCanal}.`);
 return res;
}
const perguntaEnvioPdv = () => cfgLer('pdv').enviarCliente === 'perguntar';
async function enviarVendaPdv() {
 const v = await escolherVendaPdv({titulo:'Enviar venda ao cliente', ok:'Escolher', filtro:x => x.status === 'concluida'}); if (v) await enviarVendaClientePdv(tabela('vendas').porId(v.id) ?? v);
}

// ---------- NF-e (modelo 55) no caixa ----------
const CAMPOS_NFE = [['documento', 'CPF ou CNPJ', 18], ['nome', 'Nome / razão social', 60], ['ie', 'Inscrição estadual', 14], ['cep', 'CEP', 9], ['logradouro', 'Endereço', 60], ['numero', 'Número', 10], ['complemento', 'Complemento', 60],
 ['bairro', 'Bairro', 60], ['cidade', 'Cidade', 60], ['uf', 'UF', 2], ['ibge', 'Código IBGE do município', 7], ['telefone', 'Telefone', 15], ['email', 'E-mail', 80]];
const destDePessoa = c => ({documento:soDigitos(c?.cpf || c?.documento || c?.cnpj || ''), nome:c?.nome || '', ie:c?.ie || '', cep:c?.cep || '', logradouro:c?.endereco || '', numero:c?.numero || '', complemento:c?.complemento || '', bairro:c?.bairro || '',
 cidade:c?.cidade || '', uf:c?.uf || '', ibge:c?.ibge || '', telefone:c?.tel1 || c?.telefone || '', email:c?.email || '', isento:!!c?.ieIsento});
function faltasDestNfe(x) {
 const d = soDigitos(x.documento), e = [];
 if (!(d.length === 14 ? validaCnpj(d) : d.length === 11 ? validaCpf(d) : false)) e.push('CPF ou CNPJ válido');
 if (!String(x.nome || '').trim()) e.push('nome');
 if (d.length === 14 && !soDigitos(x.ie) && !x.isento) e.push('inscrição estadual (ou marque "Isento")');
 if (soDigitos(x.cep).length !== 8) e.push('CEP');
 for (const [k, t] of [['logradouro', 'endereço'], ['numero', 'número'], ['bairro', 'bairro'], ['cidade', 'cidade']]) if (!String(x[k] || '').trim()) e.push(t);
 if (!/^[A-Z]{2}$/i.test(String(x.uf || '').trim())) e.push('UF');
 if (soDigitos(x.ibge).length !== 7) e.push('código IBGE (busque pelo CEP)');
 return e;
}
// Cadastro completo do destinatário: busca por CNPJ (Receita) e por CEP; grava no cadastro de clientes.
async function clienteNfePdv(ini = {}) {
 const r = await janelaPdv({titulo:'Destinatário da NF-e', ok:'Usar este cliente', aviso:'A NF-e exige o cadastro completo do destinatário. CNPJ: inscrição estadual ou "Isento". CPF: endereço completo com CEP.',
  corpo:`<div class="grade2">${CAMPOS_NFE.map(([k, t, m]) => `<label>${t}<input name="${k}" maxlength="${m}" autocomplete="off"${k === 'documento' ? ' autofocus' : ''}></label>`).join('')}</div>
  <div class="linha"><label class="chave"><input type="checkbox" name="isento"> Isento de inscrição estadual</label><button type="button" class="botao" id="nfCnpj">Buscar CNPJ</button><button type="button" class="botao" id="nfCep">Buscar CEP</button></div><p class="mudo" id="nfMsg"></p>`,
  aoAbrir(d) {
   d.style.width = 'min(900px,96vw)'; const q = k => d.querySelector(`[name=${k}]`), msg = t => { d.querySelector('#nfMsg').textContent = t; };
   const encher = (o, todos = false) => { for (const [k, v] of Object.entries(o)) if (q(k) && v && (todos || !q(k).value)) q(k).value = v; };
   encher(ini, true); q('isento').checked = !!ini.isento;
   const porDoc = soDigitos(ini.documento) && destDePessoa(achaClienteDocPdv(ini.documento)); if (porDoc) encher(porDoc);
   q('documento').addEventListener('change', () => { const c = achaClienteDocPdv(q('documento').value); if (c) { encher(destDePessoa(c), true); q('isento').checked = !!c.ieIsento; msg('Cliente encontrado no cadastro.'); } });
   const ibge = async () => { if (!soDigitos(q('ibge').value) && q('cidade').value && q('uf').value && typeof codigoIbge === 'function') { try { const c = await codigoIbge(q('cidade').value, q('uf').value); if (c) q('ibge').value = c; } catch {} } };
   d.querySelector('#nfCnpj').onclick = async () => { try { msg('Consultando o CNPJ…'); const c = await consultarCnpj(q('documento').value); encher({nome:c.razao, cep:c.cep, logradouro:c.logradouro, numero:c.numero, complemento:c.complemento, bairro:c.bairro, cidade:c.cidade, uf:c.uf, ibge:c.ibge, telefone:c.telefone, email:c.email}, true); await ibge(); msg('Dados da Receita preenchidos. Confira a inscrição estadual.'); } catch (e) { msg(e.message); } };
   d.querySelector('#nfCep').onclick = async () => { try { msg('Consultando o CEP…'); const c = await consultarCep(q('cep').value); encher({logradouro:c.logradouro, bairro:c.bairro, cidade:c.cidade, uf:c.uf, ibge:c.ibge}, true); await ibge(); msg('Endereço preenchido pelo CEP. Falta o número.'); } catch (e) { msg(e.message); } };
  },
  validar:x => { x.isento = x.isento === 'on'; const f = faltasDestNfe(x); return f.length ? 'Falta: ' + f.join(', ') + '.' : ''; }});
 if (!r) return null;
 const dest = {...r, documento:soDigitos(r.documento), uf:r.uf.trim().toUpperCase(), cep:soDigitos(r.cep), ibge:soDigitos(r.ibge), ie:r.isento ? '' : soDigitos(r.ie), isento:r.isento === 'on' || r.isento === true};
 const existe = achaClienteDocPdv(dest.documento), t = tabela('pessoas');
 const pes = t.salvar({...(existe ? {id:existe.id} : {codigo:String(t.todos().reduce((m, x) => Math.max(m, Number(x.codigo) || 0), 0) + 1), fornecedor:false, ativo:true}), cliente:true, nome:dest.nome, documento:dest.documento, juridica:dest.documento.length === 14,
  ie:dest.ie, ieIsento:dest.isento, cep:dest.cep, endereco:dest.logradouro, numero:dest.numero, complemento:dest.complemento, bairro:dest.bairro, cidade:dest.cidade, uf:dest.uf, ibge:dest.ibge, tel1:dest.telefone || existe?.tel1 || '', email:dest.email || existe?.email || ''});
 return {...dest, pessoaId:pes.id};
}
// NF-e de uma venda já gravada (do caixa ou da Pesquisa de vendas). A venda já baixou o estoque: a nota não baixa de novo.
async function emitirNfeDaVendaPdv(v, dest = null) {
 v = tabela('vendas').porId(v.id) ?? v;
 const atual = notaDaVenda(v);
 if (atual) throw new ErroOperacao(`A venda ${v.numero} já tem a ${nomeDoc(atual)}.`, atual.modelo === 65 ? 'Para trocar por NF-e, cancele a NFC-e em Notas fiscais e emita de novo.' : 'Reimprima ou reenvie pela Pesquisa de vendas.');
 dest = dest ?? await clienteNfePdv({...destDePessoa(achaClienteDocPdv(v.clienteDoc)), ...(v.clienteDoc ? {documento:v.clienteDoc} : {}), ...(v.clienteNome && !achaClienteDocPdv(v.clienteDoc) ? {nome:v.clienteNome} : {})});
 if (!dest) return null;
 msgPdv(`Emitindo a NF-e da venda ${v.numero}…`);
 const n = await emitirNota({modelo:55, itens:itensDaVenda(v), dest, pagamentos:(v.pagamentos ?? []).map(p => ({forma:p.forma, valor:p.valor})), vendaId:v.id, informacoes:`Venda ${v.numero} do caixa ${v.caixaNumero ?? ''}`.trim()});
 tabela('vendas').salvar({id:v.id, notaId:n.id, fiscal:situacaoFiscal(n), clienteDoc:dest.documento, clienteNome:dest.nome});
 if (n.status !== 'autorizada') { await alertaPdv('NF-e não autorizada', `A SEFAZ respondeu:\n${n.cstat || ''} ${n.motivo || ''}\n\nCorrija e emita de novo pela Pesquisa de vendas (F12 › 98).`); return n; }
 msgPdv(`NF-e ${n.numero} autorizada. Protocolo ${n.protocolo}.`);
 if (await deveImprimirPdv('nfe', true)) { try { await imprimirDanfeAcbr(n); } catch (e) { msgPdv(e.message, true); } }
 if (perguntaEnvioPdv()) await enviarVendaClientePdv(tabela('vendas').porId(v.id), {aoFinalizar:true});
 return n;
}
// F12 › 56: pede o destinatário antes, finaliza a venda e emite a NF-e (sem passar pela retaguarda).
async function finalizarNfePdv() {
 if (!pdv.caixa) { await abrirCaixaPdv(); return; }
 if (!ativosPdv().length) { msgPdv('Não há item na venda.', true); return; }
 if (modoFiscalPdv() === 'naoFiscal') { msgPdv('Este caixa está configurado só para venda não fiscal. A NF-e, se o cliente pedir, sai depois em F12 › 57.', true); return; }
 const c = pdv.venda.cliente, dest = await clienteNfePdv({...destDePessoa(achaClienteDocPdv(c.doc)), ...(c.doc ? {documento:c.doc} : {}), ...(c.nome && !achaClienteDocPdv(c.doc) ? {nome:c.nome} : {})});
 if (!dest) return;
 pdv.venda.cliente = {...c, doc:dest.documento, nome:dest.nome}; pdv.nfeDest = dest;
 await finalizarPdv('nfe');
}
// F12 › 57: a venda saiu só com o cupom de conferência e o cliente pediu a nota. Escolhe a venda, confere o cupom na tela
// e transforma em NFC-e ou NF-e (a mesma venda; o estoque não baixa de novo).
async function transformarVendaPdv(v = null) {
 v = v ?? await escolherVendaPdv({titulo:'Transformar venda em NFC-e ou NF-e', ok:'Ver a venda', filtro:x => x.status === 'concluida' && !notaDaVenda(x)});
 if (!v) return null; v = tabela('vendas').porId(v.id) ?? v;
 const r = await janelaPdv({titulo:`Venda ${v.numero} · ${brl(v.total)}`, ok:'Fechar', semOk:true, aviso:'Confira a venda. A nota sai com os mesmos itens e valores; o estoque não baixa de novo.',
  corpo:`<div style="max-height:52vh;overflow:auto;background:#fff;color:#000;padding:8px;border-radius:6px"><style>${typeof CSS_DOCUMENTOS === 'string' ? CSS_DOCUMENTOS : ''}</style>${cupomVenda(v)}</div>
  <div class="linha" style="margin-top:10px"><button type="button" class="botao" data-q="nfce">Emitir NFC-e (cupom fiscal)</button><button type="button" class="botao" data-q="nfe">Emitir NF-e (modelo 55)</button></div>`,
  aoAbrir(d, sair) { for (const b of d.querySelectorAll('[data-q]')) b.onclick = () => sair({qual:b.dataset.q}); }});
 if (!r?.qual) return null;
 if (r.qual === 'nfe') return emitirNfeDaVendaPdv(v);
 msgPdv(`Emitindo a NFC-e da venda ${v.numero}…`);
 const n = await emitirDaVendaPdv(v);
 if (n.status === 'autorizada') { msgPdv(`NFC-e ${n.numero} autorizada.`); if (await deveImprimirPdv('nfce', true)) imprimirCupom(tabela('vendas').porId(v.id) ?? v); if (perguntaEnvioPdv()) await enviarVendaClientePdv(tabela('vendas').porId(v.id), {aoFinalizar:true}); }
 else msgPdv(`NFC-e ${n.numero}: ${n.cstat || ''} ${n.motivo || ''}`, true);
 return n;
}
if (typeof FUNCOES_PDV !== 'undefined') FUNCOES_PDV.push([56, 'FINALIZAR COM NF-E (MODELO 55)', () => finalizarNfePdv()], [57, 'TRANSFORMAR VENDA EM NFC-E OU NF-E', () => transformarVendaPdv()], [58, 'ENVIAR VENDA AO CLIENTE', () => enviarVendaPdv()]);
