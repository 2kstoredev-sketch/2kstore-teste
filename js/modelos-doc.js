'use strict';
// Modelos dos documentos impressos na 2kStore: escolha do modelo de cada documento (Configurações › Modelos de documentos),
// amostra para mostrar ao cliente e a janela de visualização (DANFE, DAMDFE, NFS-e, recibo), onde dá para trocar o modelo antes de imprimir.
let prefsDocTela = null; // opções ainda não salvas da tela de modelos, usadas na amostra
// O código de barras no cupom já era uma opção da impressora do PDV: vale até a loja escolher aqui.
DOC.prefs = () => prefsDocTela ?? (c => ({...(c.cupBarras === undefined && typeof impressoraCfg === 'function' ? {cupBarras:!!impressoraCfg().mostrarBarras} : {}), ...c}))(cfgLer('documentos'));
DOC.loja = () => { const l = cfgLer('loja'), t = cfgLer('documentos'); return {nome:l.fantasia || l.razao || '', razao:l.razao || '', cnpj:l.cnpj || '', ie:l.ie || '', im:l.im || '', endereco:[l.endereco, l.numero, l.bairro].filter(Boolean).join(', '), cidade:l.cidade || '', uf:l.uf || '', fone:l.telefone || '', logo:l.logo || '',
 logoTermica:l.logo && t.logoTermicaDe === hashTxt(l.logo) ? t.logoTermica || '' : ''}; };
// Impressão digital simples do texto da logo: se a logo mudar, a versão preto e branco é refeita.
const hashTxt = t => { let h = 5381; for (let i = 0; i < t.length; i += 7) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return t.length + '-' + h.toString(36); };
async function prepararLogoTermica(forcar = false) {
 const l = cfgLer('loja'), t = cfgLer('documentos'); if (!l.logo) return '';
 if (!forcar && t.logoTermicaDe === hashTxt(l.logo) && t.logoTermica) return t.logoTermica;
 try { const img = await logoMonocromatica(l.logo, {modo:t.logoTermicaModo || 'limiar'}); armazem.gravar('2kstore.cfg.documentos', {...cfgLer('documentos'), logoTermica:img, logoTermicaDe:hashTxt(l.logo)}); return img; }
 catch (e) { logErros.gravar('logo-termica', e.message, e.stack); return ''; }
}
const gravarPrefsDoc = p => armazem.gravar('2kstore.cfg.documentos', {...cfgLer('documentos'), ...p});
const larguraPapel = (tipo, modelo) => tipo === 'nfe' && modelo === 'paisagem' ? '297mm' : tipo === 'recibo' && modelo === 'a5' ? '210mm' : ['nfce', 'cupom', 'producao'].includes(tipo) || (tipo === 'fechamento' && !modelo.startsWith('a4')) || modelo === 'bobina' ? (modelo === '58' ? '58mm' : '80mm') : '210mm';

// ---------- janela de visualização ----------
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgDoc" class="janela"><div class="jan-topo"><h2 id="docTit">Documento</h2>
 <label class="doc-mod">Modelo <select id="docModelo"></select></label><label class="doc-mod"><input type="checkbox" id="docSempre"> Usar sempre este modelo</label>
 <div class="jan-botoes"><button type="button" class="primario" id="docImp">${bi.imprimir}<span>Imprimir ou salvar PDF</span></button><button type="button" id="docFechar">Fechar <kbd>Esc</kbd></button></div></div>
 <div class="doc-area" id="docArea"></div></dialog>`);
let docAtual = null;
function desenharDoc() {
 const d = documentoImpressao(docAtual.tipo, docAtual.dado, docAtual.modelo, docAtual.extra); docAtual.doc = d;
 el('docTit').textContent = d.titulo;
 const area = el('docArea'), raiz = area.shadowRoot ?? area.attachShadow({mode:'open'});
 raiz.innerHTML = `<style>:host{display:block}.folha{background:#fff;color:#000;margin:14px auto;padding:7mm;box-shadow:0 2px 14px rgba(0,0,0,.3);box-sizing:border-box;width:${larguraPapel(d.tipo, d.modelo)};max-width:none}${d.css}</style><div class="folha">${d.html}</div>`;
}
function abrirDocumento(tipo, dado, extra = {}) {
 docAtual = {tipo, dado, extra, modelo:modeloDoc(tipo)};
 el('docModelo').innerHTML = MODELOS_DOC[tipo].lista.map(([v, r]) => `<option value="${v}" ${v === docAtual.modelo ? 'selected' : ''}>${esc(r)}</option>`).join('');
 el('docSempre').checked = false; desenharDoc(); abrirDialogo(el('dlgDoc'));
}
el('docModelo').onchange = () => { docAtual.modelo = el('docModelo').value; desenharDoc(); };
el('docFechar').onclick = () => el('dlgDoc').close();
el('dlgDoc').addEventListener('close', () => { prefsDocTela = null; });
el('docImp').onclick = () => {
 if (el('docSempre').checked) { gravarPrefsDoc({[docAtual.tipo]:docAtual.modelo}); aviso('Modelo guardado: ' + MODELOS_DOC[docAtual.tipo].lista.find(x => x[0] === docAtual.modelo)[1] + '.'); }
 const d = docAtual.doc; imprimirHtml(d.html, d.titulo, d.css, d.pagina);
};
el('dlgDoc').onF10 = () => el('docImp').click();

// Visualização dos documentos fiscais (a impressão oficial pelo ACBr continua em "Reimprimir DANFE").
function verDocumentoFiscal(n) {
 if (!n?.ini) { aviso('Esta nota não tem os dados da emissão para montar a visualização.', true); return; }
 abrirDocumento(n.modelo === 65 ? 'nfce' : 'nfe', n);
}
function verDamdfe(m) { if (!m?.ini) { aviso('Este MDF-e ainda não foi enviado: não há dados para montar o DAMDFE.', true); return; } abrirDocumento('mdfe', m); }

// ---------- Configurações › Modelos de documentos ----------
function telaModelosDoc() {
 const p = docPrefs(), l = DOC.loja();
 tela.innerHTML = cabecalho(ic.config, [['Configurações', '#configuracoes'], ['Modelos de documentos']]) + `<p class="muted">Escolha o modelo de cada documento e use “Ver amostra” para mostrar ao cliente. Os modelos fiscais seguem o leiaute da SEFAZ; mudam só a letra e a orientação da folha. A escolha vale para esta loja.</p>
 <div class="bloco"><h3>Em todos os documentos</h3><div class="campos">
  <label class="chave"><input type="checkbox" id="mdLogo" ${p.logoLoja ? 'checked' : ''}><span class="trilho"></span><span>Logo da loja no cabeçalho${l.logo ? '' : ' <small class="muted">(nenhuma logo cadastrada: cadastre em Configurações › Loja; até lá, recibo e cupom saem com a logo da K’INFOR)</small>'}</span></label>
  <label class="chave"><input type="checkbox" id="mdLogoCupom" ${p.logoCupom ? 'checked' : ''}><span class="trilho"></span><span>Logo da loja no topo do cupom de conferência (80 mm)</span></label>
  ${l.logo ? `<div class="larga md-termica"><div><b>Como a logo sai na impressora térmica</b><p class="muted">A térmica só imprime preto. A logo é convertida para preto e branco puro, no tamanho da cabeça de impressão (48 mm). Se ficar ruim, troque o tipo de conversão ou cadastre uma logo de traço simples (fundo branco, desenho escuro).</p>
   <label>Conversão<select id="mdTermModo"><option value="limiar" ${p.logoTermicaModo !== 'pontilhado' ? 'selected' : ''}>Preto e branco (logo de traço, letras)</option><option value="pontilhado" ${p.logoTermicaModo === 'pontilhado' ? 'selected' : ''}>Pontilhado (logo com foto ou degradê)</option></select></label></div>
   <div class="md-logos"><figure><img src="${esc(l.logo)}" alt=""><figcaption>Logo cadastrada</figcaption></figure><figure class="papel"><img id="mdTermPrev" alt=""><figcaption>Na térmica</figcaption></figure></div></div>` : ''}
  <label>Assinatura K’INFOR no rodapé<select id="mdAss"><option value="completa" ${p.assinatura !== 'texto' ? 'selected' : ''}>Logo da K’INFOR, telefones e site</option><option value="texto" ${p.assinatura === 'texto' ? 'selected' : ''}>Só o texto (economiza tinta)</option></select></label>
  <label class="chave"><input type="checkbox" id="mdQrNfe" ${p.qrNfe ? 'checked' : ''}><span class="trilho"></span><span>QR Code com a chave na NF-e (opcional: a SEFAZ não exige QR Code no DANFE da NF-e)</span></label></div></div>
 <div class="bloco"><h3>Cupom de conferência (não fiscal): o que sai impresso</h3><p class="muted">Vale para todos os modelos de cupom de conferência. As notas fiscais seguem o que a SEFAZ exige e não mudam.</p><div class="campos">
  <label>Cabeçalho da loja<select id="mdCab"><option value="completo" ${p.cupCabecalho === 'completo' ? 'selected' : ''}>Completo (nome, CNPJ, endereço, telefone)</option><option value="nome" ${p.cupCabecalho === 'nome' ? 'selected' : ''}>Só o nome da loja</option><option value="nenhum" ${p.cupCabecalho === 'nenhum' ? 'selected' : ''}>Sem os dados da loja</option></select></label>
  <label>Descrição dos produtos<select id="mdDesc"><option value="completa" ${p.cupDescricao !== 'reduzida' ? 'selected' : ''}>Completa</option><option value="reduzida" ${p.cupDescricao === 'reduzida' ? 'selected' : ''}>Reduzida (descrição alternativa do cadastro, ou os primeiros 26 caracteres)</option></select></label>
  <label class="chave"><input type="checkbox" id="mdCod" ${p.cupCodigo ? 'checked' : ''}><span class="trilho"></span><span>Código interno do produto</span></label>
  <label class="chave"><input type="checkbox" id="mdBar" ${p.cupBarras ? 'checked' : ''}><span class="trilho"></span><span>Código de barras do produto</span></label>
  <label class="chave"><input type="checkbox" id="mdAgr" ${p.cupAgrupar ? 'checked' : ''}><span class="trilho"></span><span>Somar itens iguais numa linha só (mesmo produto e preço)</span></label>
  <label class="chave"><input type="checkbox" id="mdPes" ${p.cupPessoas ? 'checked' : ''}><span class="trilho"></span><span>Cliente, vendedor e operador</span></label>
  <label>Ao finalizar a venda sem nota, imprimir<select id="mdFinal"><option value="cupom" ${(p.vendaFinal || 'cupom') === 'cupom' ? 'selected' : ''}>Cupom de conferência (80 mm)</option><option value="a4" ${p.vendaFinal === 'a4' ? 'selected' : ''}>Pedido de venda / romaneio A4</option><option value="ambos" ${p.vendaFinal === 'ambos' ? 'selected' : ''}>Os dois</option></select></label></div></div>
 <div class="bloco"><h3>Fechamento de caixa: conferência impressa</h3><p class="muted">Sai quando o operador fecha o caixa (e no botão Imprimir do Resumo de caixa). Escolha o modelo no cartão “Fechamento de caixa” abaixo e marque o que deve sair.</p><div class="campos">
  <label>Ao fechar o caixa<select id="mdFechImp">${[['auto', 'Imprimir sempre'], ['perguntar', 'Perguntar ao operador'], ['nao', 'Não imprimir']].map(([v, r]) => `<option value="${v}" ${(p.fechImprimir || 'auto') === v ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
  <label>Vias<select id="mdFechCop">${[1, 2, 3].map(n => `<option ${Number(p.fechCopias || 1) === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <label class="chave larga"><input type="checkbox" id="mdFechCego" ${p.fechCego ? 'checked' : ''}><span class="trilho"></span><span><b>Caixa cego</b>: o operador não vê os valores do sistema nem a diferença, só informa o que contou. Nada é impresso no caixa: o fechamento vai só para os administradores (e-mail, Telegram, WhatsApp).</span></label>
  <label class="chave larga"><input type="checkbox" id="mdFechBloq" ${p.fechBloqPendentes ? 'checked' : ''}><span class="trilho"></span><span><b>Não deixar fechar o caixa com atendimentos pendentes</b> (mesas, comandas, deliveries ou vendas salvas em aberto). Desmarcado, o caixa avisa e deixa fechar; os pendentes continuam abertos para receber depois e saem no relatório do fechamento (marque “Atendimentos pendentes” abaixo).</span></label>
  <div class="larga"><b>Enviar o fechamento para os administradores</b><p class="muted" style="margin:2px 0 6px">Os destinatários (e-mails, chats do Telegram e números do WhatsApp) e as contas ficam em Integrações › 2K Service › Avisos ao dono. Sem internet, o envio fica na fila e sai depois.</p></div>
  ${[['email', 'Por e-mail'], ['telegram', 'Pelo Telegram'], ['whatsapp', 'Pelo WhatsApp']].map(([k, r]) => `<label class="chave"><input type="checkbox" data-fenv="${k}" ${p.fechEnviar?.[k] ? 'checked' : ''}><span class="trilho"></span><span>${r}</span></label>`).join('')}
  ${[['pdf', 'Anexar o PDF'], ['xlsx', 'Anexar a planilha do Excel']].map(([k, r]) => `<label class="chave"><input type="checkbox" data-fenv="${k}" ${(p.fechEnviar?.[k] ?? true) ? 'checked' : ''}><span class="trilho"></span><span>${r}</span></label>`).join('')}
  <div class="larga"><b>O que sai no fechamento</b></div>
  ${SECOES_FECHAMENTO.map(([k, r]) => `<label class="chave"><input type="checkbox" data-fsec="${k}" ${secoesFechamento(p)[k] ? 'checked' : ''}><span class="trilho"></span><span>${esc(r)}</span></label>`).join('')}</div></div>
 <div class="md-grade">${Object.entries(MODELOS_DOC).filter(([k]) => k !== 'producao').map(([k, m]) => `<div class="bloco md-cartao"><h3>${esc(m.nome)}</h3><label>Modelo<select data-md="${k}">${m.lista.map(([v, r]) => `<option value="${v}" ${v === p[k] ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>
  <button type="button" class="botao" data-amostra="${k}">${bi.imprimir}<span>Ver amostra</span></button></div>`).join('')}</div>
 <div class="acoes"><button type="button" class="botao primario" id="mdSalvar">Salvar</button></div>`;
 const prevTerm = async (forcar) => { const img = await prepararLogoTermica(forcar); if (el('mdTermPrev')) el('mdTermPrev').src = img; };
 if (l.logo) { prevTerm(false); el('mdTermModo').onchange = () => { gravarPrefsDoc({logoTermicaModo:el('mdTermModo').value}); prevTerm(true); }; }
 const coletar = () => ({fechCego:el('mdFechCego').checked, fechBloqPendentes:el('mdFechBloq').checked, fechEnviar:Object.fromEntries([...document.querySelectorAll('[data-fenv]')].map(x => [x.dataset.fenv, x.checked])), fechImprimir:el('mdFechImp').value, fechCopias:Number(el('mdFechCop').value), fechSecoes:Object.fromEntries([...document.querySelectorAll('[data-fsec]')].map(x => [x.dataset.fsec, x.checked])), vendaFinal:el('mdFinal').value, cupCabecalho:el('mdCab').value, cupDescricao:el('mdDesc').value, cupCodigo:el('mdCod').checked, cupBarras:el('mdBar').checked, cupAgrupar:el('mdAgr').checked, cupPessoas:el('mdPes').checked, logoLoja:el('mdLogo').checked, logoCupom:el('mdLogoCupom').checked, assinatura:el('mdAss').value, qrNfe:el('mdQrNfe').checked, ...Object.fromEntries([...tela.querySelectorAll('[data-md]')].map(s => [s.dataset.md, s.value]))});
 el('mdSalvar').onclick = () => { gravarPrefsDoc(coletar()); publicarIdentidade(); aviso('Modelos de documentos salvos.'); };
 tela.onclick = e => { const b = e.target.closest('[data-amostra]'); if (!b) return;
  prefsDocTela = {...cfgLer('documentos'), ...coletar()}; // a amostra mostra as opções marcadas na tela, mesmo antes de salvar
  const k = b.dataset.amostra; abrirDocumento(k, amostrasDoc()[k], k === 'nfse' ? {loja:DOC.loja(), cfg:typeof nfseCfg === 'function' ? nfseCfg() : {}} : k === 'producao' || k === 'fechamento' ? {largura:72} : k === 'venda' ? {cliente:{nome:'CLIENTE DE EXEMPLO LTDA', doc:'45723174000110', endereco:'Av. Epitácio Pessoa, 100 - Centro', cidade:'João Pessoa', uf:'PB', fone:'(83) 99999-0000'}} : k === 'cupom' ? {largura:72, tributos:typeof tribCfg === 'function' && tribCfg().cupom ? {fed:745, est:997, mun:0, total:1742} : null} : {});
 };
 definirBusca('Procurando algo?', () => {});
}
rota('configuracoes/documentos', {nome:'Modelos de documentos', icone:'notas', tipo:'custom', pai:'configuracoes', tela:telaModelosDoc});
if (!rotas.configuracoes.itens.includes('configuracoes/documentos')) rotas.configuracoes.itens.splice(rotas.configuracoes.itens.indexOf('configuracoes/loja') + 1 || 0, 0, 'configuracoes/documentos');

// A loja publica a identidade (logo, razão social, endereço) numa tabela que sobe para a 2Kcloud: lá os recibos, cupons e DANFEs saem com a mesma logo.
function publicarIdentidade() {
 try { const t = tabela('identidadeLoja'), atual = DOC.loja(), ant = t.porId('loja'), {id, atualizadoEm, criadoEm, versao:_v, ...antes} = ant || {};
  if (!atual.cnpj && !atual.nome) return;
  if (JSON.stringify(antes) !== JSON.stringify(atual)) t.salvar({id:'loja', ...atual}); } catch (e) { logErros.gravar('identidade', e.message, e.stack); }
}
setTimeout(() => prepararLogoTermica().then(publicarIdentidade), 5000); addEventListener('hashchange', () => { if (location.hash === '#configuracoes/documentos') publicarIdentidade(); });
// Pedido de venda / romaneio em A4 (não fiscal), com os dados do cliente do cadastro e as parcelas do crediário.
function verVendaA4(v) {
 const d = soDigitos(v.clienteDoc), p = (d && tabela('pessoas').todos().find(x => soDigitos(x.cpf || x.documento) === d)) || (v.clienteNome && tabela('pessoas').todos().find(x => norm(x.nome) === norm(v.clienteNome))) || null;
 const cliente = p ? {nome:p.nome, doc:p.cpf || p.documento || '', endereco:[[p.endereco, p.numero].filter(Boolean).join(', '), p.bairro].filter(Boolean).join(' - '), cidade:p.cidade || '', uf:p.uf || '', fone:p.telefone || p.celular || ''} : {};
 const itens = (v.itens || []).map(i => ({...i, codigo:i.codigo || porIdProduto(i.produtoId)?.codigo || '', un:i.un || (porIdProduto(i.produtoId) ? siglaUn(porIdProduto(i.produtoId)) : 'UN')}));
 abrirDocumento('venda', {...v, itens}, {cliente, parcelas:tabela('contasReceber').todos().filter(r => r.vendaId === v.id).sort((a, b) => (a.parcela || 0) - (b.parcela || 0))});
}
