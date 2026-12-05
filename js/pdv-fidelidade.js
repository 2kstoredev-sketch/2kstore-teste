// 2KPDV: tara na pesagem (cadastrada, com tara automática), fidelidade (pontos, cashback ou "N compras ganha"),
// vale-troca usado como pagamento, devolução pela forma de pagamento, comprovantes 80 mm (troca, devolução, fiado)
// e as telas da retaguarda (Fidelidade; Trocas e devoluções).

// ---------- comprovante 80 mm com a loja no topo e a assinatura K'INFOR no rodapé ----------
const linCp = (a, b, cls = '') => `<div class="l ${cls}"><span>${a}</span><span>${b}</span></div>`;
function comprovanteHtml({titulo, subtitulo = '', corpo, cliente = null, rodape = ''}) {
 const l = DOC.loja() || {};
 return `<div class="cupom m-classico"><div class="c cab"><b class="fant">${esc(l.fantasia || l.nome || l.razao || '')}</b>${l.razao && l.razao !== (l.fantasia || l.nome) ? '<br>' + esc(l.razao) : ''}${l.cnpj ? '<br>CNPJ ' + esc(docFmt(l.cnpj)) : ''}${l.endereco ? `<br>${esc(l.endereco)}${l.numero ? ', ' + esc(l.numero) : ''}${l.bairro ? ' · ' + esc(l.bairro) : ''}` : ''}${l.telefone ? '<br>' + esc(l.telefone) : ''}</div><hr>
  <div class="c tit">${esc(titulo)}</div>${subtitulo ? `<div class="c">${esc(subtitulo)}</div>` : ''}<hr>${corpo}
  ${cliente && (cliente.nome || cliente.doc) ? `<hr><div>Cliente: ${esc(cliente.nome || '')}${cliente.doc ? ' · ' + esc(docFmt(cliente.doc)) : ''}</div>` : ''}<div>Operador: ${esc(nomeUsuario())}</div>${rodape}
  <div class="c aviso">NÃO É DOCUMENTO FISCAL</div>${assinaturaKinfor('', true)}</div>`;
}
function imprimirComprovantePdv(html, titulo, vias = 1) {
 const c = impressoraCfg(), mm = parseInt(c.bobina) || 80;
 const corpo = Array.from({length:Math.max(1, vias)}, (_, i) => html.replace('</div><hr>', `${vias > 1 ? `<br><b>${i ? '2ª VIA · CLIENTE' : '1ª VIA · LOJA'}</b>` : ''}</div><hr>`)).join('<div style="page-break-after:always;height:8mm"></div>');
 return imprimirHtml(corpo, titulo, `body{margin:0 ${c.mDir || 0}mm 0 ${c.mEsq || 0}mm}${CSS_DOCUMENTOS}.cupom{width:${mm - 8 - (c.mEsq || 0) - (c.mDir || 0)}mm}`, `@page{margin:3mm;size:${mm}mm auto}`);
}
const itensCp = itens => itens.map(i => `<div class="it"><div>${esc(i.descricao)}</div>${linCp(`${fmtQtd(i.qtd)} × ${brl(i.preco)}`, brl(Math.round(i.qtd * i.preco)))}</div>`).join('');

// ---------- tara ----------
const taraCfg = () => cfgLer('pdv').usarTara === true;
const tarasAtivas = () => tabela('taras').todos().filter(t => t.ativo !== false && Number(t.pesoG) > 0).sort((a, b) => Number(a.pesoG) - Number(b.pesoG));
const taraAutomatica = () => tarasAtivas().find(t => t.automatica) ?? null;
const kgTara = t => Math.round(Number(t?.pesoG || 0)) / 1000;
// Na tela e no cupom: "Tara Tigela G: −0,045 kg (−R$ 4,05) · bruto 0,545 kg"
const textoTara = i => i?.tara ? `Tara ${i.tara.nome}: −${fmtNum(i.tara.kg, 3)} kg (−${brl(i.tara.valor)}) · bruto ${fmtNum(i.qtd + i.tara.kg, 3)} kg` : '';
// Linhas extras do item no cupom: tara e observação (cada uma liga/desliga em Configurações do PDV › Cupom).
const taraDoc = i => (i?.tara ? `<br><small>${esc(textoTara(i))}</small>` : '') + (i?.obsCupom ? `<br><small>Obs.: ${esc(i.obsCupom)}</small>` : '');
const selectTaraHtml = (atual = '') => `<label>Tara<select name="tara"><option value="">Sem tara</option>${tarasAtivas().map(t => `<option value="${esc(t.id)}"${t.id === atual ? ' selected' : ''}>${esc(t.nome)} · ${fmtNum(kgTara(t), 3)} kg${t.automatica ? ' (automática)' : ''}</option>`).join('')}</select></label>`;
function aplicarTaraItem(i, t, preco = i.preco) {
 const bruto = i.qtd + (i.tara?.kg || 0), kg = kgTara(t);
 if (t && !(bruto - kg > 0)) throw new ErroOperacao(`A tara ${t.nome} (${fmtNum(kg, 3)} kg) é maior que o peso (${fmtNum(bruto, 3)} kg).`, 'Confira a tara escolhida ou pese de novo.');
 i.qtd = Math.round((bruto - kg) * 1000) / 1000; i.tara = t ? {id:t.id, nome:t.nome, kg, valor:Math.round(kg * preco)} : undefined; if (!t) delete i.tara;
 return i;
}
// Tecla T: escolhe (ou troca) a tara do item pesado selecionado.
async function taraItemPdv() {
 if (!taraCfg()) { msgPdv('A tara está desligada (Configurações do PDV › Quantidade e peso).', true); return; }
 if (!tarasAtivas().length) { msgPdv('Nenhuma tara cadastrada (Configurações › Ponto de venda › Taras).', true); return; }
 const its = ativosPdv(), i = its[pdv.sel] ?? its[its.length - 1], p = i && porIdProduto(i.produtoId);
 if (!i || !(p?.flags?.balanca || unidadeFracionavel(p?.unidadeId))) { msgPdv('Selecione um item pesado (de balança ou de quilo) para aplicar a tara.', true); return; }
 const r = await janelaPdv({titulo:`Tara · ${i.descricao}`, ok:'Aplicar', aviso:`Peso bruto ${fmtNum(i.qtd + (i.tara?.kg || 0), 3)} kg. A tara sai do peso e do valor, e aparece na tela e no cupom.`, corpo:selectTaraHtml(i.tara?.id || taraAutomatica()?.id || '')});
 if (!r) return;
 aplicarTaraItem(i, tarasAtivas().find(t => t.id === r.tara) ?? null); desenharPdv();
 msgPdv(i.tara ? `Tara ${i.tara.nome} aplicada: −${fmtNum(i.tara.kg, 3)} kg (−${brl(i.tara.valor)}).` : 'Tara retirada do item.');
}

// ---------- fidelidade ----------
const FID_PADRAO = {ativo:false, modo:'pontos', pontosPorReal:1, valorPonto:5, minResgate:100, cashbackPct:5, comprasN:10, compraMin:2000, premio:2000, validadeDias:180, minUso:0, semFiado:true, cupom:true};
const fidCfg = () => ({...FID_PADRAO, ...(armazem.ler('2kstore.cfg.fidelidade') || {})});
const FID_MODOS = {pontos:'Pontos (cada R$ vale pontos; troca por desconto)', cashback:'Cashback (parte da compra volta como crédito)', compras:'Cartão fidelidade (a cada N compras, ganha um prêmio em R$)'};
const tabFid = () => tabela('fidelidadeMov');
const clienteFidPdv = c => c && (c.doc || c.nome) ? ((typeof achaClienteDocPdv === 'function' ? achaClienteDocPdv(c.doc) : null) ?? tabela('pessoas').todos().find(p => c.nome && norm(p.nome) === norm(c.nome)) ?? null) : null;
function saldoFid(clienteId, quando = new Date().toISOString()) {
 const l = tabFid().todos().filter(m => m.clienteId === clienteId), vivo = m => m.tipo !== 'ganho' || !m.validade || m.validade >= quando.slice(0, 10);
 const pontos = l.filter(vivo).reduce((t, m) => t + (m.pontos || 0), 0), valor = l.filter(vivo).reduce((t, m) => t + (m.valor || 0), 0);
 const ult = l.filter(m => m.tipo === 'premio-zera').map(m => m.data).sort().pop() || '';
 const compras = l.filter(m => m.tipo === 'compra' && m.data > ult).length;
 return {pontos:Math.max(0, pontos), valor:Math.max(0, valor), compras};
}
// Quanto do saldo pode virar desconto agora (em centavos)
function resgatavelFid(clienteId) {
 const c = fidCfg(), s = saldoFid(clienteId);
 if (c.modo === 'pontos') return s.pontos >= c.minResgate ? Math.floor(s.pontos * c.valorPonto) : 0;
 return s.valor >= (c.minUso || 0) ? s.valor : 0;
}
function textoSaldoFid(clienteId) {
 const c = fidCfg(), s = saldoFid(clienteId);
 if (c.modo === 'pontos') return `${fmtNum(s.pontos, 0)} ponto(s) = ${brl(Math.floor(s.pontos * c.valorPonto))}${s.pontos < c.minResgate ? ` (troca a partir de ${c.minResgate})` : ''}`;
 if (c.modo === 'cashback') return `cashback disponível ${brl(s.valor)}`;
 return `${s.compras} de ${c.comprasN} compra(s)${s.valor ? ` · prêmio disponível ${brl(s.valor)}` : ''}`;
}
// Tecla C / F12 › 61: mostra o saldo do cliente da venda e usa como pagamento (entra como parcial "FIDELIDADE").
async function fidelidadePdv() {
 const c = fidCfg(); if (!c.ativo) { msgPdv('A fidelidade está desligada (retaguarda › Vendas › Fidelidade).', true); return; }
 const cli = clienteFidPdv(pdv.venda.cliente);
 if (!cli) { msgPdv('Informe o cliente da venda (F4) com CPF ou nome do cadastro.', true); return; }
 const jaUsado = (pdv.venda.parciais ?? []).filter(x => x.ref?.tipo === 'fidelidade').reduce((t, x) => t + x.valor, 0);
 const pode = Math.max(0, resgatavelFid(cli.id) - jaUsado), falta = Math.max(0, totalPdv() - (pdv.venda.parciais ?? []).reduce((t, x) => t + x.valor, 0));
 const usar = Math.min(pode, falta);
 const r = await janelaPdv({titulo:`Fidelidade · ${cli.nome}`, ok:usar > 0 ? `Usar ${brl(usar)}` : 'Fechar', aviso:`Saldo: ${textoSaldoFid(cli.id)}.`, semOk:!(usar > 0),
  corpo:usar > 0 ? `<label>Valor a usar nesta venda (até ${brl(usar)})<input name="v" inputmode="decimal" value="${reais(usar)}" autofocus></label>` : `<p>${pode > 0 ? 'Não há valor a pagar nesta venda.' : 'Ainda não há saldo para usar.'}</p>`,
  validar:x => { const v = centavos(x.v); return v > 0 && v <= usar ? '' : `Informe um valor até ${brl(usar)}.`; }});
 if (!r || !(usar > 0)) return;
 const v = centavos(r.v), pontos = c.modo === 'pontos' ? Math.ceil(v / c.valorPonto) : 0;
 if (!await liberar('pdv', 'Usar fidelidade', `${cli.nome}: ${brl(v)}`)) return;
 pdv.venda.parciais = [...(pdv.venda.parciais ?? []), {forma:'FIDELIDADE', tipo:'Fidelidade', valor:v, recebido:v, previsto:hoje(), ref:{tipo:'fidelidade', clienteId:cli.id, pontos}}];
 desenharPdv(); msgPdv(`Fidelidade: ${brl(v)} abatido da venda.`);
}
// Depois de gravar a venda: baixa o saldo usado e lança o que o cliente ganhou.
function fidelidadeDaVenda(v) {
 const c = fidCfg(); if (!c.ativo || v.status !== 'concluida') return null;
 const cli = clienteFidPdv({doc:v.clienteDoc, nome:v.clienteNome}); if (!cli) return null;
 const agora = new Date().toISOString(), base = {clienteId:cli.id, clienteNome:cli.nome, vendaId:v.id, vendaNumero:v.numero, data:agora, operador:nomeUsuario()};
 for (const p of (v.pagamentos ?? []).filter(x => x.ref?.tipo === 'fidelidade')) tabFid().salvar({...base, tipo:'uso', pontos:-(p.ref.pontos || 0), valor:c.modo === 'pontos' ? 0 : -p.valor});
 // Base que gera ganho: o que foi pago em dinheiro de verdade (fora fidelidade, vale-troca e, se marcado, fiado)
 const fora = (v.pagamentos ?? []).filter(x => x.ref?.tipo === 'fidelidade' || x.ref?.tipo === 'vale' || (c.semFiado && /prazo|fiado|credi[aá]rio|conta/i.test(`${x.forma} ${x.tipo}`) && x.recebido === 0)).reduce((t, x) => t + x.valor, 0);
 const baseVal = Math.max(0, (v.total || 0) - fora), validade = c.validadeDias > 0 ? CALC.diaLocal(new Date(Date.now() + c.validadeDias * 864e5).toISOString()) : '';
 let ganho = null;
 if (c.modo === 'pontos') { const pts = Math.floor(baseVal / 100 * c.pontosPorReal); if (pts > 0) ganho = tabFid().salvar({...base, tipo:'ganho', pontos:pts, valor:0, validade}); }
 else if (c.modo === 'cashback') { const val = Math.round(baseVal * c.cashbackPct / 100); if (val > 0) ganho = tabFid().salvar({...base, tipo:'ganho', pontos:0, valor:val, validade}); }
 else if (baseVal >= c.compraMin) {
  tabFid().salvar({...base, tipo:'compra', pontos:0, valor:0});
  if (saldoFid(cli.id).compras >= c.comprasN) { ganho = tabFid().salvar({...base, tipo:'ganho', pontos:0, valor:c.premio, validade, premio:true}); tabFid().salvar({...base, tipo:'premio-zera', pontos:0, valor:0, data:new Date(Date.now() + 1).toISOString()}); }
 }
 const res = {cliente:cli.nome, ganho:ganho ? (ganho.pontos ? `${ganho.pontos} ponto(s)` : brl(ganho.valor) + (ganho.premio ? ' de prêmio' : ' de cashback')) : '', saldo:textoSaldoFid(cli.id)};
 tabela('vendas').salvar({id:v.id, fidelidade:res});
 return res;
}
const fidelidadeDoc = v => v?.fidelidade && fidCfg().cupom ? `<hr><div class="c"><b>FIDELIDADE</b>${v.fidelidade.ganho ? `<br>Nesta compra você ganhou ${esc(v.fidelidade.ganho)}` : ''}<br>${esc(v.fidelidade.cliente)}: ${esc(v.fidelidade.saldo)}</div>` : '';

// ---------- vale-troca como pagamento ----------
const saldoVale = vt => Math.max(0, (vt.valor || 0) - (vt.usadoValor || 0));
async function usarValeTrocaPdv() {
 const r = await janelaPdv({titulo:'Usar vale-troca', ok:'Usar', corpo:'<label>Número do vale-troca<input name="c" inputmode="numeric" autofocus autocomplete="off"></label>', validar:x => { const vt = tabela('valesTroca').todos().find(y => String(y.codigo) === String(x.c).trim()); return !vt ? 'Vale-troca não encontrado.' : vt.cancelado ? 'Este vale-troca foi cancelado.' : !(saldoVale(vt) > 0) ? 'Este vale-troca já foi usado.' : (pdv.venda.parciais ?? []).some(p => p.ref?.valeId === vt.id) ? 'Este vale já está nesta venda.' : ''; }});
 if (!r) return;
 const vt = tabela('valesTroca').todos().find(y => String(y.codigo) === String(r.c).trim()), falta = Math.max(0, totalPdv() - (pdv.venda.parciais ?? []).reduce((t, x) => t + x.valor, 0)), usar = Math.min(saldoVale(vt), falta);
 if (!(usar > 0)) { msgPdv('Lance os produtos antes de usar o vale-troca.', true); return; }
 pdv.venda.parciais = [...(pdv.venda.parciais ?? []), {forma:'VALE TROCA', tipo:'Vale-troca', valor:usar, recebido:usar, previsto:hoje(), ref:{tipo:'vale', valeId:vt.id, codigo:vt.codigo}}];
 desenharPdv(); msgPdv(`Vale-troca ${vt.codigo}: ${brl(usar)} abatido${saldoVale(vt) > usar ? `; sobra ${brl(saldoVale(vt) - usar)} no vale` : ''}.`);
}
function valesDaVenda(v) {
 for (const p of (v.pagamentos ?? []).filter(x => x.ref?.tipo === 'vale')) {
  const vt = tabela('valesTroca').porId(p.ref.valeId); if (!vt) continue;
  const usado = (vt.usadoValor || 0) + p.valor;
  tabela('valesTroca').salvar({id:vt.id, usadoValor:usado, usado:usado >= vt.valor, usos:[...(vt.usos ?? []), {vendaId:v.id, vendaNumero:v.numero, valor:p.valor, data:v.data, operador:nomeUsuario()}]});
  auditar('caixa', 'Vale-troca usado', `Vale ${vt.codigo}: ${brl(p.valor)} na venda ${v.numero}`, {tabela:'valesTroca', registro:vt.id});
 }
}

// ---------- troca e devolução (substitui a janela antiga do F12 › 73) ----------
async function trocaDevolucaoPdv() {
 if (!pdv.caixa) { msgPdv('Abra o caixa primeiro.', true); return; }
 const itens = []; let prod = null;
 const formas = formasAtivas().filter(f => !f.geraReceber).map(f => f.descricao);
 const v = await janelaPdv({titulo:'Troca / devolução', ok:'Salvar',
  corpo:`<div class="linha"><label><input type="radio" name="tipo" value="vale" checked> <b>Vale-troca</b> (o cliente leva crédito para a próxima compra)</label><label><input type="radio" name="tipo" value="devolucao"> <b>Devolução</b> (o dinheiro volta ao cliente)</label></div>
   <div class="linha"><label style="flex:1">Venda de origem (nº, opcional)<input name="venda" inputmode="numeric" autocomplete="off"></label><label style="flex:2">Cliente<input name="cliente" autocomplete="off"></label><label style="flex:1">CPF/CNPJ<input name="doc" autocomplete="off"></label></div>
   <div class="linha"><label style="flex:1.2">Código (F2 pesquisa)<input id="tdCod" autocomplete="off" autofocus></label><label style="flex:2">Produto<input id="tdNome" readonly tabindex="-1"></label><label style="width:110px">Preço<input id="tdPr" inputmode="decimal"></label><label style="width:90px">Qtd.<input id="tdQt" inputmode="decimal" value="1"></label><button type="button" class="botao" id="tdAdd">Incluir</button></div>
   <div style="max-height:26vh;overflow:auto"><table><thead><tr><th>Código</th><th>Produto</th><th class="n">Qtd.</th><th class="n">Preço</th><th class="n">Total</th><th></th></tr></thead><tbody id="tdL"></tbody></table></div>
   <div class="linha"><label style="flex:2">Motivo<input name="motivo" maxlength="120" autocomplete="off" placeholder="Ex.: tamanho errado, defeito"></label><label style="flex:1" id="tdFormaL" hidden>Devolver em<select name="forma">${formas.map(f => `<option>${esc(f)}</option>`).join('')}</select></label><label class="chave" style="align-self:end"><input type="checkbox" name="voltaEstoque" checked> Produto volta ao estoque</label></div><p id="tdTot" class="mudo"></p>`,
  validar(x) { if (!itens.length) return 'Inclua ao menos um produto.'; if (!String(x.motivo || '').trim()) return 'Informe o motivo.';
   const t = somar(itens, i => Math.round(i.qtd * i.preco)); if (x.tipo === 'devolucao' && x.forma === formaDinheiroPdv()) { const din = formasDoCaixaPdv(pdv.caixa).find(y => y.forma === formaDinheiroPdv())?.calculado ?? 0; if (t > din) return `Não há ${brl(t)} em dinheiro no caixa (tem ${brl(din)}).`; } return ''; },
  aoAbrir(d) {
   d.style.width = 'min(960px,96vw)';
   const q = s => d.querySelector(s), cod = q('#tdCod'), nome = q('#tdNome'), pr = q('#tdPr'), qt = q('#tdQt'), err = t => { q('.erro').textContent = t; };
   const por = p => { prod = p; nome.value = p?.descricao ?? ''; pr.value = p ? reais(precoAtual(p)) : ''; cod.value = p?.codigo ?? cod.value; };
   const des = () => { q('#tdL').innerHTML = itens.map((i, n) => `<tr><td>${esc(i.codigo)}</td><td>${esc(i.descricao)}</td><td class="n">${fmtQtd(i.qtd)}</td><td class="n">${brl(i.preco)}</td><td class="n">${brl(Math.round(i.qtd * i.preco))}</td><td><button type="button" class="botao" data-del="${n}">×</button></td></tr>`).join('') || '<tr><td colspan="6" class="mudo">Nenhum produto.</td></tr>'; q('#tdTot').textContent = `Total: ${brl(somar(itens, i => Math.round(i.qtd * i.preco)))}`; };
   const add = () => { if (!prod) return err('Escolha o produto (código ou F2).'); const qq = numero(qt.value), p = centavos(pr.value); if (!(qq > 0) || !(p >= 0)) return err('Preço e quantidade inválidos.');
    itens.push({produtoId:prod.id, codigo:prod.codigo, descricao:prod.descricao, qtd:qq, preco:p}); prod = null; cod.value = ''; nome.value = ''; pr.value = ''; qt.value = '1'; err(''); des(); cod.focus(); };
   // Venda de origem: traz o cliente e os itens com o preço que foi pago.
   q('[name=venda]').addEventListener('change', e => { const vo = tabela('vendas').todos().find(x => String(x.numero) === e.target.value.trim() && x.status === 'concluida'); if (!vo) { err(e.target.value ? 'Venda não encontrada.' : ''); return; }
    q('[name=cliente]').value = vo.clienteNome || ''; q('[name=doc]').value = vo.clienteDoc || ''; err(`Venda ${vo.numero} de ${dataBr(vo.data)}: inclua só os itens que voltaram.`); vendaOrigem = vo; });
   cod.addEventListener('keydown', async e => { if (e.key === 'F2') { e.preventDefault(); const p = await escolherProdutoPdv(); if (p) { por(p); qt.focus(); } else cod.focus(); } if (e.key === 'Enter') { e.preventDefault(); const vo = vendaOrigem, it = vo?.itens?.find(i => i.codigo === cod.value.trim()); const p = acharProdutoPdv(cod.value); if (p) { por(p); if (it) pr.value = reais(Math.round((it.qtd * it.preco - (it.desconto || 0)) / it.qtd)); qt.focus(); } else err('Produto não encontrado.'); } });
   qt.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }); q('#tdAdd').onclick = add;
   q('#tdL').onclick = e => { const b = e.target.closest('[data-del]'); if (b) { itens.splice(Number(b.dataset.del), 1); des(); } };
   for (const r of d.querySelectorAll('[name=tipo]')) r.onchange = () => { q('#tdFormaL').hidden = q('[name=tipo]:checked').value !== 'devolucao'; };
   des();
  }});
 if (!v) { vendaOrigem = null; return; }
 const total = somar(itens, i => Math.round(i.qtd * i.preco)), devol = v.tipo === 'devolucao';
 const aut = await liberar('pdv', devol ? 'Devolução em dinheiro' : 'Vale-troca', `${brl(total)} · ${v.motivo}`); if (!aut) { vendaOrigem = null; return; }
 const numeroT = tabela('trocas').todos().reduce((m, x) => Math.max(m, Number(x.numero) || 0), 0) + 1, agora = new Date().toISOString(), rotulo = `${devol ? 'Devolução' : 'Vale-troca'} ${numeroT}`;
 if (v.voltaEstoque) for (const i of itens) moverEstoqueProduto(porIdProduto(i.produtoId), i.qtd, rotulo, 'devolucao');
 if (devol) tabela('caixaMov').salvar({caixaId:pdv.caixa.id, data:agora, tipo:'devolucao', forma:v.forma, valor:total, motivo:`${rotulo} · ${v.motivo}`, usuario:nomeUsuario(), autorizadoPor:aut});
 const vale = devol ? null : tabela('valesTroca').salvar({codigo:numeroT, valor:total, usadoValor:0, usado:false, data:agora, cliente:v.cliente.trim(), doc:soDigitos(v.doc), trocaNumero:numeroT});
 const reg = tabela('trocas').salvar({numero:numeroT, data:agora, tipo:v.tipo, total, itens, motivo:v.motivo.trim(), forma:devol ? v.forma : 'VALE TROCA', voltaEstoque:!!v.voltaEstoque, vendaOrigem:vendaOrigem?.numero ?? (v.venda || ''), vendaOrigemId:vendaOrigem?.id ?? '',
  cliente:v.cliente.trim(), doc:soDigitos(v.doc), caixaSessao:pdv.caixa.id, caixa:caixaNumero(), operador:nomeUsuario(), autorizadoPor:aut, valeId:vale?.id ?? ''});
 auditar('caixa', devol ? 'Devolução' : 'Vale-troca emitido', `${rotulo}: ${brl(total)} · ${itens.length} item(ns) · ${v.motivo}${devol ? ' · devolvido em ' + v.forma : ''}`, {tabela:'trocas', registro:reg.id, autorizadoPor:aut, gravidade:devol ? 'alta' : 'media'});
 vendaOrigem = null;
 await imprimirComprovantePdv(comprovanteTrocaHtml(reg), rotulo, devol ? 2 : 1);
 msgPdv(`${rotulo} salvo(a): ${brl(total)}.`);
}
let vendaOrigem = null;
function comprovanteTrocaHtml(t) {
 const devol = t.tipo === 'devolucao';
 return comprovanteHtml({titulo:devol ? `DEVOLUÇÃO Nº ${t.numero}` : `VALE-TROCA Nº ${t.numero}`, subtitulo:dataHoraBr(t.data), cliente:{nome:t.cliente, doc:t.doc},
  corpo:`${t.vendaOrigem ? `<div>Referente à venda nº ${esc(t.vendaOrigem)}</div>` : ''}<div>Produtos devolvidos${t.voltaEstoque ? ' (voltaram ao estoque)' : ''}:</div>${itensCp(t.itens)}<hr>${linCp('<b>' + (devol ? 'VALOR DEVOLVIDO' : 'CRÉDITO DO VALE') + '</b>', `<b>${brl(t.total)}</b>`, 'total')}${devol ? linCp('Devolvido em', esc(t.forma)) : ''}<div>Motivo: ${esc(t.motivo || '')}</div>`,
  rodape:devol ? '<br><br><div class="c">______________________________<br>Assinatura do cliente (recebi o valor acima)</div>' : `<hr><div class="c"><b>Apresente este comprovante no caixa.</b><br>Vale como pagamento na próxima compra, informando o nº ${t.numero} (F12 › 60).</div>`});
}

// ---------- fiado: comprovante de conta assinada (confissão de dívida) ----------
function comprovanteFiadoHtml(v) {
 const cad = clienteFidPdv({doc:v.clienteDoc, nome:v.clienteNome}), cr = tabela('contasReceber').todos();
 const doCliente = r => cad ? (r.clienteId === cad.id || norm(r.cliente) === norm(cad.nome)) : norm(r.cliente) === norm(v.clienteNome || '');
 const desta = cr.filter(r => r.vendaId === v.id).sort((a, b) => (a.parcela || 0) - (b.parcela || 0));
 const anterior = cr.filter(r => r.vendaId !== v.id && doCliente(r) && !(r.pago >= r.valor)).reduce((t, r) => t + (r.valor || 0) - (r.pago || 0), 0);
 const nesta = desta.reduce((t, r) => t + (r.valor || 0), 0), l = DOC.loja() || {};
 return comprovanteHtml({titulo:'COMPROVANTE DE VENDA A PRAZO', subtitulo:`Venda ${v.numero} · ${dataHoraBr(v.data)}`, cliente:{nome:v.clienteNome || cad?.nome, doc:v.clienteDoc || cad?.documento},
  corpo:`${(v.itens ?? []).filter(i => !i.cancelado).map(i => linCp(`${fmtQtd(i.qtd)} ${esc(i.descricao)}`, brl(Math.round(i.qtd * i.preco) - Math.round(i.desconto || 0)))).join('')}<hr>
   ${linCp('Total da compra', brl(v.total))}${linCp('<b>Nesta compra, a prazo</b>', `<b>${brl(nesta)}</b>`)}${desta.map(r => linCp(`Parcela ${r.parcela || 1}${desta.length > 1 ? '/' + desta.length : ''} · vence ${dataBr(r.vencimento)}`, brl(r.valor))).join('')}<hr>
   ${linCp('Saldo anterior em aberto', brl(anterior))}${linCp('<b>TOTAL DEVIDO</b>', `<b>${brl(anterior + nesta)}</b>`, 'total')}<hr>
   <div style="text-align:justify">Reconheço que devo a ${esc(l.razao || l.fantasia || 'esta loja')}${l.cnpj ? ', CNPJ ' + esc(docFmt(l.cnpj)) : ''}, a quantia de <b>${brl(nesta)}</b> (${esc(valorPorExtenso(nesta))}) referente às mercadorias acima, que recebi em perfeito estado, e me comprometo a pagá-la nos vencimentos indicados.</div>`,
  rodape:`<br><br><div class="c">______________________________<br>${esc(v.clienteNome || cad?.nome || 'Cliente')}${v.clienteDoc ? '<br>' + esc(docFmt(v.clienteDoc)) : ''}</div>`});
}
const valorPorExtenso = c => CALC.extenso ? CALC.extenso(c) : brl(c);
async function comprovanteFiadoPdv(v) {
 const modo = cfgLer('pdv').comprovanteFiado || 'sempre'; if (modo === 'nao') return;
 if (!(v.pagamentos ?? []).some(p => tabela('contasReceber').todos().some(r => r.vendaId === v.id))) return;
 if (modo === 'perguntar' && !await confirmarPdv('Venda a prazo', 'Imprimir o comprovante para o cliente assinar?', 'Imprimir')) return;
 await imprimirComprovantePdv(comprovanteFiadoHtml(v), `Venda a prazo ${v.numero}`, Number(cfgLer('pdv').viasFiado) || 2);
}

// ---------- depois de gravar a venda (chamado pelo finalizarPdv) ----------
async function aposGravarVendaPdv(venda) {
 try { valesDaVenda(venda); } catch (e) { logErros?.gravar?.('pdv', e.message, e.stack); }
 try { const f = fidelidadeDaVenda(venda); if (f?.ganho) msgPdv(`${f.cliente} ganhou ${f.ganho}. Saldo: ${f.saldo}.`); } catch (e) { logErros?.gravar?.('pdv', e.message, e.stack); }
 try { await comprovanteFiadoPdv(tabela('vendas').porId(venda.id) ?? venda); } catch (e) { msgPdv(e.message, true); }
}

if (typeof FUNCOES_PDV !== 'undefined') FUNCOES_PDV.push([60, 'USAR VALE-TROCA', () => usarValeTrocaPdv()], [61, 'FIDELIDADE / CASHBACK DO CLIENTE', () => fidelidadePdv()], [62, 'TARA NO ITEM', () => taraItemPdv()]);

// ---------- retaguarda: Fidelidade ----------
function telaFidelidade() {
 const c = fidCfg(), cli = new Map();
 for (const m of tabFid().todos()) { if (!cli.has(m.clienteId)) cli.set(m.clienteId, {nome:m.clienteNome, ult:''}); const x = cli.get(m.clienteId); if (m.data > x.ult) x.ult = m.data; }
 const linhas = [...cli.entries()].map(([id, x]) => ({id, nome:x.nome, ult:x.ult, s:saldoFid(id), txt:textoSaldoFid(id)})).sort((a, b) => b.ult.localeCompare(a.ult));
 const num = (k, r, o = '') => `<label>${r}<input data-fd="${k}" type="number" step="any" min="0" value="${esc(c[k])}" ${o}></label>`, din = (k, r) => `<label>${r}<input data-fdm="${k}" inputmode="decimal" value="${reais(c[k])}"></label>`;
 tela.innerHTML = cabecalho(ic.vendas, [['Vendas', '#vendas'], ['Fidelidade']]) + `
 <p class="muted">Programa de fidelidade do caixa: o cliente identificado na venda (F4) acumula e usa o saldo no PDV (tecla C ou F12 › 61). O cupom mostra o que ganhou e o saldo.</p>
 <div class="bloco"><h3>Programa</h3><div class="campos">
  <label class="chave"><input type="checkbox" id="fdAtivo" ${c.ativo ? 'checked' : ''}><span class="trilho"></span><span><b>Fidelidade ligada</b></span></label>
  <label>Tipo<select id="fdModo">${Object.entries(FID_MODOS).map(([k, t]) => `<option value="${k}" ${c.modo === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  ${num('validadeDias', 'Validade do que o cliente ganha (dias; 0 = não vence)')}</div>
  <div class="campos" data-modo="pontos">${num('pontosPorReal', 'Pontos por R$ 1,00 gasto')}<label>Valor de 1 ponto (centavos)<input data-fd="valorPonto" type="number" step="any" min="0" value="${esc(c.valorPonto)}"></label>${num('minResgate', 'Mínimo de pontos para trocar')}</div>
  <div class="campos" data-modo="cashback">${num('cashbackPct', 'Cashback (% da compra)')}${din('minUso', 'Uso mínimo do cashback (R$)')}</div>
  <div class="campos" data-modo="compras">${num('comprasN', 'Compras para ganhar o prêmio')}${din('compraMin', 'Valor mínimo da compra que conta (R$)')}${din('premio', 'Prêmio (R$ de desconto na próxima compra)')}</div>
  <div class="campos"><label class="chave"><input type="checkbox" id="fdFiado" ${c.semFiado ? 'checked' : ''}><span class="trilho"></span><span>Venda fiado (a prazo) não gera ganho</span></label><label class="chave"><input type="checkbox" id="fdCupom" ${c.cupom ? 'checked' : ''}><span class="trilho"></span><span>Mostrar ganho e saldo no cupom</span></label></div>
  <p class="muted" id="fdEx"></p><div class="acoes"><button class="botao primario" id="fdSalvar" type="button">Salvar</button></div></div>
 <div class="bloco"><h3>Clientes no programa (${linhas.length})</h3>${linhas.length ? `<div class="tabela-area"><table><thead><tr><th>Cliente</th><th>Saldo</th><th>Último movimento</th><th></th></tr></thead><tbody>${linhas.map(x => `<tr><td>${esc(x.nome)}</td><td>${esc(x.txt)}</td><td>${dataHoraBr(x.ult)}</td><td><button class="botao" type="button" data-ext="${esc(x.id)}">Extrato</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nenhum cliente acumulou ainda.</p>'}</div>`;
 const modo = () => { const m = el('fdModo').value; for (const b of tela.querySelectorAll('[data-modo]')) b.hidden = b.dataset.modo !== m;
  const n = lerFid(); el('fdEx').textContent = m === 'pontos' ? `Exemplo: compra de R$ 100,00 = ${fmtNum(100 * n.pontosPorReal, 0)} ponto(s) = ${brl(Math.floor(100 * n.pontosPorReal * n.valorPonto))} de desconto.` : m === 'cashback' ? `Exemplo: compra de R$ 100,00 devolve ${brl(Math.round(10000 * n.cashbackPct / 100))} de crédito.` : `Exemplo: ${n.comprasN} compras de pelo menos ${brl(n.compraMin)} = ${brl(n.premio)} de desconto na próxima.`; };
 const lerFid = () => { const n = {...fidCfg(), ativo:el('fdAtivo').checked, modo:el('fdModo').value, semFiado:el('fdFiado').checked, cupom:el('fdCupom').checked};
  for (const i of tela.querySelectorAll('[data-fd]')) n[i.dataset.fd] = Math.max(0, Number(i.value) || 0); for (const i of tela.querySelectorAll('[data-fdm]')) n[i.dataset.fdm] = centavos(i.value) || 0; return n; };
 el('fdModo').onchange = modo; tela.querySelectorAll('[data-fd],[data-fdm]').forEach(i => i.oninput = modo); modo();
 el('fdSalvar').onclick = () => { const n = lerFid(); if (n.modo === 'compras' && !(n.comprasN >= 1)) { aviso('Informe quantas compras dão o prêmio.', true); return; } armazem.gravar('2kstore.cfg.fidelidade', n); auditar('configuracao', 'Fidelidade alterada', `${FID_MODOS[n.modo]} · ${n.ativo ? 'ligada' : 'desligada'}`); aviso('Fidelidade salva.'); };
 for (const b of tela.querySelectorAll('[data-ext]')) b.onclick = () => { const l = tabFid().todos().filter(m => m.clienteId === b.dataset.ext && m.tipo !== 'premio-zera').sort((a, z) => z.data.localeCompare(a.data));
  window.open(URL.createObjectURL(relatorioPdf({titulo:'Extrato de fidelidade', arquivo:'fidelidade', subtitulo:`${l[0]?.clienteNome || ''} · ${textoSaldoFid(b.dataset.ext)}`, colunas:[{t:'Data'}, {t:'Movimento'}, {t:'Venda'}, {t:'Pontos', tipo:'num'}, {t:'Valor', tipo:'moeda'}, {t:'Validade'}],
   linhas:l.map(m => [dataHoraBr(m.data), {ganho:m.premio ? 'Prêmio' : 'Ganho', uso:'Usado', compra:'Compra contada'}[m.tipo] || m.tipo, m.vendaNumero ?? '', m.pontos || '', m.valor || '', m.validade ? dataBr(m.validade) : ''])}))); };
}
rota('vendas/fidelidade', {nome:'Fidelidade e cashback', icone:'vendas', tipo:'custom', pai:'vendas', tela:telaFidelidade});

// ---------- retaguarda: Trocas e devoluções (histórico, itens, vales) ----------
function telaTrocas() {
 const de = el('trDe')?.value || CALC.diaLocal(new Date(Date.now() - 30 * 864e5).toISOString()), ate = el('trAte')?.value || hoje();
 const l = tabela('trocas').todos().filter(t => CALC.diaLocal(t.data) >= de && CALC.diaLocal(t.data) <= ate).sort((a, b) => b.data.localeCompare(a.data));
 const vales = tabela('valesTroca').todos().sort((a, b) => (b.data || '').localeCompare(a.data || ''));
 const rel = () => ({titulo:'Trocas e devoluções', arquivo:'trocas-devolucoes', subtitulo:`${dataBr(de)} a ${dataBr(ate)}`, colunas:[{t:'Nº'}, {t:'Data'}, {t:'Tipo'}, {t:'Produto'}, {t:'Qtd', tipo:'num'}, {t:'Valor', tipo:'moeda'}, {t:'Motivo'}, {t:'Venda'}, {t:'Operador'}, {t:'Autorizou'}],
  linhas:l.flatMap(t => t.itens.map(i => [t.numero, dataHoraBr(t.data), t.tipo === 'vale' ? 'Vale-troca' : 'Devolução', i.descricao, i.qtd, Math.round(i.qtd * i.preco), t.motivo || '', t.vendaOrigem || '', t.operador || '', t.autorizadoPor || ''])),
  resumo:[['Vales-troca', `${l.filter(t => t.tipo === 'vale').length} · ${brl(somar(l.filter(t => t.tipo === 'vale'), t => t.total))}`], ['Devoluções', `${l.filter(t => t.tipo !== 'vale').length} · ${brl(somar(l.filter(t => t.tipo !== 'vale'), t => t.total))}`]]});
 tela.innerHTML = cabecalho(ic.vendas, [['Vendas', '#vendas'], ['Trocas e devoluções']]) + `
 <p class="muted">Feitas no caixa (F12 › 73). Cada uma devolve os produtos ao estoque (se marcado), fica na auditoria com quem autorizou e imprime o comprovante. O vale-troca é usado como pagamento na próxima compra (F12 › 60).</p>
 <div class="bloco"><div class="campos"><label>De<input type="date" id="trDe" value="${de}"></label><label>Até<input type="date" id="trAte" value="${ate}"></label></div>
  <div class="acoes"><button class="botao" id="trPdf" type="button">PDF</button> <button class="botao" id="trXlsx" type="button">Planilha</button></div></div>
 <div class="bloco"><h3>Histórico (${l.length})</h3>${l.length ? `<div class="tabela-area"><table><thead><tr><th>Nº</th><th>Data</th><th>Tipo</th><th>Produtos</th><th class="num">Total</th><th>Motivo</th><th>Venda</th><th>Operador</th><th></th></tr></thead><tbody>${l.map(t => `<tr><td>${t.numero}</td><td>${dataHoraBr(t.data)}</td><td>${t.tipo === 'vale' ? 'Vale-troca' : 'Devolução · ' + esc(t.forma || '')}</td><td>${esc(t.itens.map(i => `${fmtQtd(i.qtd)} ${i.descricao}`).join('; '))}</td><td class="num">${brl(t.total)}</td><td>${esc(t.motivo || '')}</td><td>${esc(t.vendaOrigem || '')}</td><td>${esc(t.operador || '')}</td><td><button class="botao" type="button" data-cp="${esc(t.id)}">Comprovante</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nada no período.</p>'}</div>
 <div class="bloco"><h3>Vales-troca</h3>${vales.length ? `<div class="tabela-area"><table><thead><tr><th>Nº</th><th>Emitido</th><th>Cliente</th><th class="num">Valor</th><th class="num">Saldo</th><th>Usado em</th></tr></thead><tbody>${vales.slice(0, 200).map(v => `<tr><td>${v.codigo}</td><td>${v.data ? dataHoraBr(v.data) : ''}</td><td>${esc(v.cliente || '')}</td><td class="num">${brl(v.valor)}</td><td class="num">${brl(saldoVale(v))}</td><td>${esc((v.usos ?? []).map(u => `venda ${u.vendaNumero} (${brl(u.valor)})`).join(', '))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nenhum vale-troca.</p>'}</div>`;
 el('trDe').onchange = el('trAte').onchange = () => telaTrocas();
 el('trPdf').onclick = () => window.open(URL.createObjectURL(relatorioPdf(rel())));
 el('trXlsx').onclick = () => baixarBlob(relatorioXlsx(rel()), 'trocas-devolucoes.xlsx');
 for (const b of tela.querySelectorAll('[data-cp]')) b.onclick = () => { const t = tabela('trocas').porId(b.dataset.cp); imprimirComprovantePdv(comprovanteTrocaHtml(t), `Troca ${t.numero}`); };
}
rota('vendas/devolucoes', {nome:'Trocas e devoluções', icone:'cubo', tipo:'custom', pai:'vendas', tela:telaTrocas});
if (rotas.vendas && !rotas.vendas.itens.includes('vendas/fidelidade')) rotas.vendas.itens.splice(rotas.vendas.itens.indexOf('vendas/devolucoes') + 1, 0, 'vendas/fidelidade');
