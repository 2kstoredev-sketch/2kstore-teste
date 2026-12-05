'use strict';
// Ordem de serviço e orçamento (assistência técnica, oficina, serviços em geral).
// Fluxo: Em análise → Aguardando aprovação (orçamento) → Aprovado → Em reparo ⇄ Aguardando peça → Pronto → Entregue (faturada). Cada mudança fica no histórico da OS.
const tabOS = () => tabela('ordensServico');
const OS_STATUS = [['analise', 'Em análise', '#6b7280'], ['orcamento', 'Aguardando aprovação', '#d19a00'], ['aprovado', 'Aprovado', '#1a73e8'], ['em-reparo', 'Em reparo', '#7c4dff'], ['aguardando-peca', 'Aguardando peça', '#e65100'], ['pronto', 'Pronto para retirada', '#2e9e4f'], ['entregue', 'Entregue', '#1b5e20'], ['reprovado', 'Reprovado', '#b3261e'], ['cancelado', 'Cancelado', '#6d6d6d']];
const osRotulo = k => OS_STATUS.find(s => s[0] === k)?.[1] ?? k, osCor = k => OS_STATUS.find(s => s[0] === k)?.[2] ?? '#666';
const OS_TERMO = 'A garantia cobre somente o serviço executado e as peças trocadas, pelo prazo informado, e não cobre mau uso, queda, líquidos, violação do lacre ou intervenção de terceiros. Equipamentos não retirados em 90 dias após o aviso poderão ser vendidos para cobrir os custos, conforme a lei.';
const osCfg = () => ({garantiaDias:90, validadeOrcamento:7, termo:OS_TERMO, ...cfgLer('os')});
const osNum = o => String(o.numero).padStart(5, '0');
const proximoNumeroOS = () => tabOS().todos().reduce((m, o) => Math.max(m, Number(o.numero) || 0), 0) + 1;
function osTotais(o) {
 const ln = i => Math.round(i.qtd * i.preco), serv = (o.itens ?? []).filter(i => i.tipo === 'servico').reduce((t, i) => t + ln(i), 0), peca = (o.itens ?? []).filter(i => i.tipo === 'peca').reduce((t, i) => t + ln(i), 0);
 return {servicos:serv, pecas:peca, desconto:o.desconto ?? 0, total:Math.max(0, serv + peca - (o.desconto ?? 0))};
}
const osCliente = o => [o.cliente, o.fone && 'Tel ' + o.fone, o.doc && 'CPF/CNPJ ' + o.doc].filter(Boolean).join(' · ');
function osHistorico(o, status, nota = '') { return [...(o.historico ?? []), {em:new Date().toISOString(), status, por:nomeUsuario(), nota}]; }
// ---------- impressão ----------
function htmlOS(o, tipo = 'os') {
 const l = cfgLer('loja'), c = osCfg(), t = osTotais(o), orc = tipo === 'orcamento', eq = o.equipamento ?? {};
 const linhas = (o.itens ?? []).map(i => `<tr><td>${i.tipo === 'peca' ? 'Peça' : 'Serviço'}</td><td>${esc(i.descricao)}</td><td class="n">${fmtNum(i.qtd, 3).replace(/,?0+$/, '')}</td><td class="n">${brl(i.preco)}</td><td class="n">${brl(Math.round(i.qtd * i.preco))}</td></tr>`).join('');
 const validade = orc ? somaDias((o.criadoEmDia ?? hoje()), Number(c.validadeOrcamento) || 7) : '';
 return `<div style="font:12px Arial,sans-serif;max-width:190mm"><div style="display:flex;justify-content:space-between;border-bottom:2px solid #000;padding-bottom:6px"><div><b style="font-size:15px">${esc(l.fantasia || l.razao || config.empresa)}</b><br>${esc([l.endereco, l.numero, l.bairro, l.cidade].filter(Boolean).join(', '))}<br>${l.cnpj ? 'CNPJ ' + esc(l.cnpj) + ' · ' : ''}${esc(l.telefone || '')}</div><div style="text-align:right"><b style="font-size:16px">${orc ? 'ORÇAMENTO' : 'ORDEM DE SERVIÇO'} Nº ${osNum(o)}</b><br>Entrada: ${esc(dataBr(o.entradaDia))}${o.previsao ? '<br>Previsão: ' + esc(dataBr(o.previsao)) : ''}${orc ? '<br>Válido até: ' + esc(dataBr(validade)) : ''}</div></div>
 <p><b>Cliente:</b> ${esc(osCliente(o))}</p>${eq.tipo || eq.modelo ? `<p><b>Equipamento:</b> ${esc([eq.tipo, eq.marca, eq.modelo].filter(Boolean).join(' '))}${eq.serie ? ' · Série/IMEI ' + esc(eq.serie) : ''}${eq.acessorios ? ' · Acessórios: ' + esc(eq.acessorios) : ''}</p>` : ''}
 ${o.defeito ? `<p><b>Defeito relatado:</b> ${esc(o.defeito)}</p>` : ''}${o.laudo ? `<p><b>Laudo técnico:</b> ${esc(o.laudo)}</p>` : ''}${o.tecnico ? `<p><b>Técnico:</b> ${esc(o.tecnico)}</p>` : ''}
 <table style="width:100%;border-collapse:collapse;margin-top:6px" border="1" cellpadding="4"><thead><tr><th>Tipo</th><th>Descrição</th><th>Qtd</th><th>Unit.</th><th>Total</th></tr></thead><tbody>${linhas || '<tr><td colspan="5">Sem itens ainda.</td></tr>'}</tbody></table>
 <p style="text-align:right">Serviços ${brl(t.servicos)} · Peças ${brl(t.pecas)}${t.desconto ? ' · Desconto −' + brl(t.desconto) : ''}<br><b style="font-size:15px">TOTAL ${brl(t.total)}</b></p>${o.obs ? `<p><b>Observações:</b> ${esc(o.obs)}</p>` : ''}
 ${orc ? '<p>Orçamento sujeito à aprovação do cliente. Peças e valores podem mudar se o defeito for diferente do analisado.</p>' : `<p style="font-size:10px"><b>Garantia:</b> ${Number(o.garantiaDias) || 0} dias. ${esc(c.termo)}</p><div style="display:flex;gap:40px;margin-top:34px"><div style="flex:1;border-top:1px solid #000;text-align:center">Cliente</div><div style="flex:1;border-top:1px solid #000;text-align:center">${esc(l.fantasia || 'Assistência')}</div></div>`}
 ${rodapeKinfor()}</div>`;
}
const imprimirOS = (o, tipo) => imprimirHtml(htmlOS(o, tipo), (tipo === 'orcamento' ? 'Orçamento ' : 'OS ') + osNum(o), 'td,th{font-size:11px}.n{text-align:right}', '@page{margin:10mm}');
function textoOrcamento(o) {
 const t = osTotais(o), eq = o.equipamento ?? {}; return [`*Orçamento ${osNum(o)}* · ${config.empresa}`, `Cliente: ${o.cliente}`, eq.modelo ? `Equipamento: ${[eq.tipo, eq.marca, eq.modelo].filter(Boolean).join(' ')}` : '', '', ...(o.itens ?? []).map(i => `• ${i.descricao} (${i.qtd}×) ${brl(Math.round(i.qtd * i.preco))}`), '', `*Total: ${brl(t.total)}*`, `Para aprovar, responda esta mensagem.`, rodapeTexto()].filter(x => x !== '').join('\n');
}
// ---------- cadastro / edição ----------
async function salvarOS(o, atual) {
 const base = {...atual, ...o}; if (!base.cliente?.trim()) throw new ErroOperacao('Informe o nome do cliente.', 'Digite o nome ou escolha um cliente já cadastrado.');
 if (!base.avulso && !base.defeito?.trim()) throw new ErroOperacao('Descreva o defeito relatado pelo cliente.', 'Escreva o que o cliente disse que está acontecendo com o equipamento.');
 for (const i of base.itens ?? []) if (!(i.qtd > 0) || !(i.preco >= 0) || !i.descricao) throw new ErroOperacao('Há um item sem descrição, quantidade ou valor.', 'Revise a tabela de itens da OS.');
 if ((base.desconto ?? 0) > osTotais({...base, desconto:0}).total) throw new ErroOperacao('O desconto é maior que o total da OS.', 'Diminua o desconto.');
 const novo = !base.id;
 const reg = tabOS().salvar({...base, ...(novo ? {numero:proximoNumeroOS(), entradaDia:hoje(), criadoEmDia:hoje(), status:base.avulso ? 'orcamento' : 'analise', historico:osHistorico({}, base.avulso ? 'orcamento' : 'analise', 'OS aberta')} : {})});
 return reg;
}
function editarOS(id = '', inicial = {}) {
 return new Promise(resolve => {
  let o = id ? tabOS().porId(id) : {itens:[], desconto:0, garantiaDias:osCfg().garantiaDias, equipamento:{}, ...inicial};
  const clientes = tabela('pessoas').todos().filter(p => p.cliente === true || p.cliente === 'true'), produtos = typeof listaProdutosOpcoes === 'function' ? listaProdutosOpcoes() : [], tecnicos = tabela('funcionarios').todos().filter(f => f.ativo !== false);
  const d = document.createElement('dialog'); d.id = 'dlgOS'; d.style.cssText = 'width:min(1000px,96vw);max-height:94vh;overflow:auto';
  const trava = o.status === 'entregue' || o.status === 'cancelado';
  d.innerHTML = `<form method="dialog" novalidate><h2>${o.id ? 'OS ' + osNum(o) + ' · ' + esc(osRotulo(o.status)) : (o.avulso ? 'Novo orçamento' : 'Nova ordem de serviço')}</h2><p class="erro" id="osErro" role="alert"></p>
  <datalist id="osClis">${clientes.map(c => `<option value="${esc(c.nome)}"></option>`).join('')}</datalist><datalist id="osProds">${produtos.map(p => `<option value="${esc(rotuloProduto(p))}"></option>`).join('')}</datalist>
  <div class="campos"><label>Cliente<input name="cliente" list="osClis" value="${esc(o.cliente ?? '')}" autocomplete="off"></label><label>Telefone / WhatsApp<input name="fone" value="${esc(o.fone ?? '')}" inputmode="tel"></label><label>CPF / CNPJ<input name="doc" value="${esc(o.doc ?? '')}"></label>
  ${o.avulso ? '' : `<label>Equipamento (tipo)<input name="tipo" value="${esc(o.equipamento?.tipo ?? '')}" placeholder="Celular, notebook, TV..."></label><label>Marca<input name="marca" value="${esc(o.equipamento?.marca ?? '')}"></label><label>Modelo<input name="modelo" value="${esc(o.equipamento?.modelo ?? '')}"></label><label>Série / IMEI<input name="serie" value="${esc(o.equipamento?.serie ?? '')}"></label><label>Acessórios deixados<input name="acessorios" value="${esc(o.equipamento?.acessorios ?? '')}" placeholder="Carregador, capa..."></label>
  <label>Senha / padrão do aparelho (opcional)<input name="senhaAparelho" value="${esc(o.equipamento?.senhaAparelho ?? '')}"></label>`}
  <label>Técnico<select name="tecnico"><option value="">—</option>${tecnicos.map(t => `<option ${t.nome === o.tecnico ? 'selected' : ''}>${esc(t.nome)}</option>`).join('')}</select></label><label>Previsão de entrega<input type="date" name="previsao" value="${esc(o.previsao ?? '')}"></label><label>Garantia (dias)<input type="number" name="garantiaDias" value="${esc(o.garantiaDias ?? 90)}" min="0"></label></div>
  ${o.avulso ? '' : `<label>Defeito relatado pelo cliente<textarea name="defeito" rows="2">${esc(o.defeito ?? '')}</textarea></label><label>Laudo técnico<textarea name="laudo" rows="2">${esc(o.laudo ?? '')}</textarea></label>`}
  <h3>Serviços e peças</h3><table style="width:100%"><thead><tr><th>Tipo</th><th>Descrição</th><th>Qtd</th><th>Unit.</th><th>Total</th><th></th></tr></thead><tbody id="osItens"></tbody></table>
  <div class="campos" ${trava ? 'hidden' : ''}><label>Tipo<select id="iTipo"><option value="servico">Serviço</option><option value="peca">Peça (do estoque)</option></select></label><label>Descrição ou produto<input id="iDesc" list="osProds" autocomplete="off"></label><label>Qtd<input id="iQtd" value="1" inputmode="decimal"></label><label>Valor unitário (R$)<input id="iPreco" inputmode="decimal"></label><button type="button" id="iAdd" class="botao">Adicionar</button></div>
  <div class="campos"><label>Desconto (R$)<input name="desconto" value="${esc(reais(o.desconto ?? 0).replace('.', ','))}" inputmode="decimal"></label><label>Observações<input name="obs" value="${esc(o.obs ?? '')}"></label></div><p id="osTot" style="text-align:right;font-size:1.1em"></p>
  ${(o.historico ?? []).length ? `<details><summary>Histórico (${o.historico.length})</summary>${o.historico.slice().reverse().map(h => `<div>${esc(dataHoraBr(h.em))} · <b>${esc(osRotulo(h.status))}</b> · ${esc(h.por)}${h.nota ? ' · ' + esc(h.nota) : ''}</div>`).join('')}</details>` : ''}
  <div class="rodape" style="flex-wrap:wrap;gap:6px"><button type="button" id="osSalvar" class="primario" ${trava ? 'hidden' : ''}>Salvar</button>${o.id ? `<button type="button" id="osImp">Imprimir OS</button><button type="button" id="osOrc">Imprimir orçamento</button><button type="button" id="osWpp">Enviar orçamento (WhatsApp)</button>` : ''}
  ${o.id && !trava ? `<select id="osStatus">${OS_STATUS.map(s => `<option value="${s[0]}" ${s[0] === o.status ? 'selected' : ''}>${esc(s[1])}</option>`).join('')}</select><button type="button" id="osMudar">Mudar situação</button>` : ''}${o.id && !trava && ['pronto', 'aprovado', 'em-reparo', 'entregue'].includes(o.status) ? '<button type="button" id="osFat">Faturar / entregar</button>' : ''}${o.id && o.vendaId && (typeof moduloAtivo !== 'function' || moduloAtivo('nfse')) ? '<button type="button" id="osNfse">NFS-e</button>' : ''}<button value="x">Fechar</button></div></form>`;
  document.body.append(d); abrirDialogo(d); d.addEventListener('close', () => { d.remove(); resolve(o); });
  const f = d.querySelector('form'), erro = t => { d.querySelector('#osErro').textContent = t; }, val = n => f.elements[n]?.value ?? '';
  const desenhar = () => {
   d.querySelector('#osItens').innerHTML = (o.itens ?? []).map((i, n) => `<tr><td>${i.tipo === 'peca' ? 'Peça' : 'Serviço'}</td><td>${esc(i.descricao)}</td><td>${esc(i.qtd)}</td><td>${brl(i.preco)}</td><td>${brl(Math.round(i.qtd * i.preco))}</td><td>${trava ? '' : `<button type="button" data-x="${n}">×</button>`}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nenhum item ainda.</td></tr>';
   const t = osTotais({...o, desconto:centavos(val('desconto') || '0')}); d.querySelector('#osTot').innerHTML = `Serviços ${brl(t.servicos)} · Peças ${brl(t.pecas)} · <b>Total ${brl(t.total)}</b>`;
  };
  const coletar = () => ({...o, cliente:val('cliente').trim(), fone:soDigitos(val('fone')), doc:val('doc').trim(), tecnico:val('tecnico'), previsao:val('previsao'), garantiaDias:Number(val('garantiaDias')) || 0, desconto:centavos(val('desconto') || '0'), obs:val('obs'),
   ...(o.avulso ? {} : {defeito:val('defeito'), laudo:val('laudo'), equipamento:{tipo:val('tipo'), marca:val('marca'), modelo:val('modelo'), serie:val('serie'), acessorios:val('acessorios'), senhaAparelho:val('senhaAparelho')}})});
  const gravar = async () => { try { erro(''); const c = coletar(); const reg = await salvarOS(c, o.id ? tabOS().porId(o.id) : {}); 
    if (!reg.clienteId && reg.cliente && f.elements.cliente) { const ex = clientes.find(x => norm(x.nome) === norm(reg.cliente)); if (ex) tabOS().salvar({id:reg.id, clienteId:ex.id}); else { const p = tabela('pessoas').salvar({nome:reg.cliente, cliente:true, ativo:true, tel1:reg.fone, cpf:reg.doc}); tabOS().salvar({id:reg.id, clienteId:p.id}); } }
    o = tabOS().porId(reg.id); return o; } catch (e) { if (e instanceof ErroOperacao) erro(textoOperacao(e)); else tratarErro('os', e); return null; } };
  f.elements.cliente.addEventListener('change', () => { const c = clientes.find(x => norm(x.nome) === norm(val('cliente'))); if (c) { if (!val('fone')) f.elements.fone.value = c.tel1 || c.telefone || ''; if (!val('doc')) f.elements.doc.value = c.cpf || c.cnpj || ''; } });
  d.querySelector('#iDesc').addEventListener('change', () => { if (d.querySelector('#iTipo').value !== 'peca') return; const p = acharProduto(d.querySelector('#iDesc').value, produtos); if (p) d.querySelector('#iPreco').value = reais(p.precoVarejo ?? p.venda ?? 0).replace('.', ','); });
  d.querySelector('#iAdd').onclick = () => { try { const tipo = d.querySelector('#iTipo').value, txt = d.querySelector('#iDesc').value.trim(), qtd = numero(d.querySelector('#iQtd').value), preco = centavos(d.querySelector('#iPreco').value || '0');
   if (!txt) throw new ErroOperacao('Informe a descrição do item.', 'Escreva o serviço ou escolha a peça na lista.'); if (!(qtd > 0)) throw new ErroOperacao('A quantidade precisa ser maior que zero.');
   let item = {tipo, descricao:txt, qtd, preco, produtoId:'', custo:0};
   if (tipo === 'peca') { const p = acharProduto(txt, produtos); if (!p) throw new ErroOperacao('Escolha a peça na lista de produtos.', 'Para peça do estoque, digite o código ou o nome e selecione na lista.'); item = {...item, descricao:p.descricao, produtoId:p.id, custo:p.custo ?? 0, codigo:p.codigo, categoriaId:p.categoriaId ?? '', preco:preco || (p.precoVarejo ?? p.venda ?? 0)}; }
   if (!(item.preco >= 0)) throw new ErroOperacao('Informe o valor do item.'); o = {...o, itens:[...(o.itens ?? []), item]}; d.querySelector('#iDesc').value = ''; d.querySelector('#iPreco').value = ''; d.querySelector('#iQtd').value = '1'; erro(''); desenhar(); } catch (e) { if (e instanceof ErroOperacao) erro(textoOperacao(e)); else tratarErro('os-item', e); } };
  d.querySelector('#osItens').onclick = e => { const b = e.target.closest('[data-x]'); if (b) { o = {...o, itens:o.itens.filter((_, n) => n !== Number(b.dataset.x))}; desenhar(); } };
  f.elements.desconto.addEventListener('input', desenhar);
  d.querySelector('#osSalvar')?.addEventListener('click', async () => { const r = await gravar(); if (r) { aviso('OS ' + osNum(r) + ' salva.'); d.close(); } });
  d.querySelector('#osImp')?.addEventListener('click', async () => { const r = await gravar(); if (r) imprimirOS(r, 'os'); });
  d.querySelector('#osOrc')?.addEventListener('click', async () => { const r = await gravar(); if (r) imprimirOS(r, 'orcamento'); });
  d.querySelector('#osWpp')?.addEventListener('click', async () => { const r = await gravar(); if (r) abrirEnvio({canal:'whatsapp', titulo:'Orçamento ' + osNum(r), mensagem:textoOrcamento(r), telefone:r.fone}); });
  d.querySelector('#osMudar')?.addEventListener('click', async () => { const r = await gravar(); if (!r) return; const novo = d.querySelector('#osStatus').value; if (novo === r.status) return; try { await mudarStatusOS(r, novo); d.close(); } catch (e) { if (e instanceof ErroOperacao) erro(textoOperacao(e)); else tratarErro('os-status', e); } });
  d.querySelector('#osFat')?.addEventListener('click', async () => { const r = await gravar(); if (!r) return; d.close(); faturarOS(r.id); });
  d.querySelector('#osNfse')?.addEventListener('click', () => { d.close(); if (typeof emitirNfseDaOS === 'function') emitirNfseDaOS(o.id); });
  desenhar();
 });
}
async function mudarStatusOS(o, novo, nota = '') {
 if (novo === 'orcamento' && !(o.itens ?? []).length) throw new ErroOperacao('Para pedir aprovação, a OS precisa ter ao menos um serviço ou peça.', 'Adicione os itens do orçamento e tente de novo.');
 if (novo === 'entregue' && !o.vendaId) throw new ErroOperacao('Para entregar, fature a OS primeiro.', 'Use o botão Faturar / entregar: ele recebe o pagamento e dá baixa nas peças.');
 if (novo === 'cancelado' && !(await confirmar('Cancelar a OS ' + osNum(o) + '?', {titulo:'Cancelar OS', ok:'Cancelar OS', perigo:true}))) return;
 tabOS().salvar({id:o.id, status:novo, historico:osHistorico(o, novo, nota), ...(novo === 'aprovado' ? {aprovadoEm:new Date().toISOString()} : {}), ...(novo === 'entregue' ? {entregueEm:new Date().toISOString()} : {})});
 aviso('OS ' + osNum(o) + ': ' + osRotulo(novo) + '.'); if (typeof telaOS === 'function' && location.hash.startsWith('#os')) telaOS();
}
// Fatura: gera a venda (canal OS), dá baixa nas peças, registra o recebimento e marca a OS como entregue.
function faturarOS(id) {
 const o = tabOS().porId(id); if (!o) return; if (o.vendaId) { aviso('Esta OS já foi faturada (venda ' + (tabela('vendas').porId(o.vendaId)?.numero ?? '') + ').', true); return; }
 const t = osTotais(o), formas = tabela('formasPagamento').todos().filter(x => x.ativa !== false); if (!formas.length) throw new ErroOperacao('Não há forma de pagamento cadastrada.', 'Cadastre em Vendas › Formas de pagamento.');
 if (!(t.total > 0)) throw new ErroOperacao('A OS não tem valor para faturar.', 'Adicione serviços ou peças com valor.');
 abrirForm({titulo:`Faturar OS ${osNum(o)} · ${brl(t.total)}`, aviso:'Registra a venda, dá baixa nas peças do estoque e marca a OS como entregue.', ok:'Faturar e entregar',
  campos:[{n:'forma', r:'Forma de pagamento', t:'sel', op:formas.map(x => x.descricao)}, {n:'valor', r:'Valor recebido', t:'din', padrao:reais(t.total).replace('.', ',')}],
  salvar(v) {
   const forma = formas.find(x => x.descricao === v.forma), peg = o.itens.filter(i => i.tipo === 'peca' && i.produtoId);
   if (v.valor < t.total && !forma.geraReceber) throw new ErroOperacao('O valor recebido é menor que o total da OS.', 'Receba o valor total ou use uma forma a prazo (com cliente cadastrado).');
   for (const i of peg) { const p = porIdProduto(i.produtoId); if (p && p.estoque < i.qtd && !(typeof cfgLer('estoque').permiteNegativo !== 'undefined' && cfgLer('estoque').permiteNegativo)) throw new ErroOperacao(`Estoque insuficiente de ${p.descricao}: há ${fmtNum(p.estoque, 3)} e a OS usa ${i.qtd}.`, 'Dê entrada da peça no estoque antes de faturar.'); }
   const prazo = /cr[eé]dito/i.test(forma.tipo) ? 30 : /d[eé]bito/i.test(forma.tipo) ? 1 : 0, numeroV = proximoNumeroVenda();
   const itens = o.itens.map(i => ({produtoId:i.produtoId ?? '', codigo:i.codigo ?? (i.tipo === 'servico' ? 'SERV' : ''), descricao:(i.tipo === 'servico' ? 'Serviço: ' : '') + i.descricao, categoriaId:i.categoriaId ?? '', qtd:i.qtd, preco:i.preco, desconto:0, custo:i.custo ?? 0, obs:'', promocao:false}));
   let resto = o.desconto ?? 0; if (resto) { const base = itens.reduce((s, i) => s + Math.round(i.qtd * i.preco), 0); itens.forEach((i, n) => { const liq = Math.round(i.qtd * i.preco), parte = n === itens.length - 1 ? resto : Math.min(resto, Math.round((o.desconto) * liq / base)); i.desconto = parte; resto -= parte; }); }
   const venda = tabela('vendas').salvar({numero:numeroV, osId:o.id, data:new Date().toISOString(), status:'concluida', caixa:'', caixaSessao:'', operador:nomeUsuario(), vendedorId:'', vendedor:o.tecnico ?? '', clienteNome:o.cliente, clienteDoc:o.doc ?? '', canal:'os', entrega:null, substituiu:'', desconto:o.desconto ?? 0, devolvido:0, total:t.total, troco:0, obs:'OS ' + osNum(o), cancelados:[], fiscal:'nao',
    pagamentos:[{forma:forma.descricao, tipo:forma.tipo, valor:t.total, taxa:0, previsto:somaDias(hoje(), prazo), recebido:prazo === 0 && !forma.geraReceber ? t.total : 0}], itens});
   for (const i of peg) { const p = porIdProduto(i.produtoId); if (p) movimentar(p, 'venda', -i.qtd, `OS ${osNum(o)}`, {permiteNegativo:true}); }
   if (forma.geraReceber) tabela('contasReceber').salvar({cliente:o.cliente, titulo:`OS ${osNum(o)}`, tipo:'', emissao:hoje(), vencimento:somaDias(hoje(), 30), valor:t.total, vendaId:venda.id});
   tabOS().salvar({id:o.id, vendaId:venda.id, status:'entregue', entregueEm:new Date().toISOString(), historico:osHistorico(o, 'entregue', 'Faturada na venda ' + numeroV)});
  }, depois() { aviso('OS faturada e entregue.'); if (location.hash.startsWith('#os')) telaOS(); }});
}
// ---------- telas ----------
let osFiltro = 'abertas';
function telaOS() {
 const todas = tabOS().todos().sort((a, b) => (Number(b.numero) || 0) - (Number(a.numero) || 0)), conta = k => todas.filter(o => k === 'abertas' ? !['entregue', 'cancelado', 'reprovado'].includes(o.status) : k === 'todas' ? true : o.status === k).length;
 const chip = (k, r) => `<button class="botao ${osFiltro === k ? 'primario' : ''}" data-f="${k}">${esc(r)} (${conta(k)})</button>`;
 tela.innerHTML = cabecalho(ic.listagem, [['Ordem de serviço']]) + `<div class="acoes" style="margin-bottom:10px"><button class="botao primario" id="osNova">+ Nova OS</button><button class="botao" id="osAvulso">+ Orçamento avulso</button><a class="botao" href="#os/nfse">Notas de serviço (NFS-e)</a><a class="botao" href="#os/config">Configurar</a></div>
 <div class="acoes" id="osChips" style="margin-bottom:10px">${chip('abertas', 'Em aberto')}${OS_STATUS.map(s => chip(s[0], s[1])).join('')}${chip('todas', 'Todas')}</div><div class="tabela-area"><table><thead><tr><th>Nº</th><th>Entrada</th><th>Cliente</th><th>Equipamento</th><th>Situação</th><th class="num">Total</th><th>Previsão</th></tr></thead><tbody id="osL"></tbody></table></div><p class="vazio" id="osVazio" hidden>Nenhuma OS neste filtro.</p>`;
 const lista = () => { const q = norm(el('busca').value.trim()); const l = todas.filter(o => (osFiltro === 'abertas' ? !['entregue', 'cancelado', 'reprovado'].includes(o.status) : osFiltro === 'todas' ? true : o.status === osFiltro) && (!q || norm([osNum(o), o.cliente, o.fone, o.equipamento?.modelo, o.equipamento?.serie].join(' ')).includes(q)));
  el('osL').innerHTML = l.map(o => `<tr data-id="${esc(o.id)}" style="cursor:pointer"><td>${osNum(o)}</td><td>${esc(dataBr(o.entradaDia))}</td><td>${esc(o.cliente)}</td><td>${esc([o.equipamento?.tipo, o.equipamento?.marca, o.equipamento?.modelo].filter(Boolean).join(' ') || (o.avulso ? 'orçamento avulso' : ''))}</td><td><span style="background:${osCor(o.status)};color:#fff;border-radius:99px;padding:2px 10px;font-size:.85em">${esc(osRotulo(o.status))}</span></td><td class="num">${brl(osTotais(o).total)}</td><td>${esc(o.previsao ? dataBr(o.previsao) : '')}</td></tr>`).join(''); el('osVazio').hidden = l.length > 0; };
 definirBusca('Número, cliente, telefone, modelo ou série', lista); lista();
 el('osChips').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { osFiltro = b.dataset.f; telaOS(); } };
 el('osL').onclick = async e => { const tr = e.target.closest('[data-id]'); if (tr) { await editarOS(tr.dataset.id); telaOS(); } };
 el('osNova').onclick = async () => { await editarOS(''); telaOS(); }; el('osAvulso').onclick = async () => { await editarOS('', {avulso:true}); telaOS(); };
 atalhoNovo = () => el('osNova').click();
}
function telaOSConfig() {
 const c = osCfg();
 tela.innerHTML = cabecalho(ic.config, [['Ordem de serviço', '#os'], ['Configurar']]) + `<form id="fOs" class="campos" novalidate><label>Garantia padrão (dias)<input name="garantiaDias" type="number" min="0" value="${esc(c.garantiaDias)}"></label><label>Validade do orçamento (dias)<input name="validadeOrcamento" type="number" min="1" value="${esc(c.validadeOrcamento)}"></label><label style="grid-column:1/-1">Termo de garantia impresso na OS<textarea name="termo" rows="5">${esc(c.termo)}</textarea></label><div class="acoes"><button class="botao primario">Salvar</button></div></form>`;
 el('fOs').onsubmit = e => { e.preventDefault(); const f = e.target.elements; armazem.gravar('2kstore.cfg.os', {garantiaDias:Number(f.garantiaDias.value) || 0, validadeOrcamento:Math.max(1, Number(f.validadeOrcamento.value) || 7), termo:f.termo.value}); aviso('Configuração salva.'); };
}
rota('os', {nome:'Ordem de serviço', icone:'listagem', tipo:'custom', pai:null, tela:telaOS});
rota('os/config', {nome:'Configurar OS', icone:'config', tipo:'custom', pai:'os', tela:telaOSConfig});
if (typeof registrarModulo === 'function') registrarModulo('os', 'OS e orçamento', versao);
