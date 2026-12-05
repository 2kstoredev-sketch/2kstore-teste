'use strict';
// Pedidos de NF-e e MDF-e feitos na 2Kcloud. A nota sai daqui (certificado e ACBr da loja): a Cloud grava o pedido na tabela
// "solicitacoesFiscais", que chega por aqui pela rede de caixas. O computador marcado em Notas fiscais › Configuração fiscal
// ("Este computador emite os pedidos da 2Kcloud") emite sozinho a cada 20 s; os outros mostram o aviso com o botão "Emitir agora".
// O resultado (número, chave, situação ou o erro) volta para a 2Kcloud pela mesma tabela.
const tabSolic = () => tabela('solicitacoesFiscais');
const solicitacoesPendentes = () => { try { return tabSolic().todos().filter(s => s.status === 'pendente'); } catch { return []; } };
let processandoSolic = false;
async function processarSolicitacao(s) {
 const t = tabSolic(); s = t.porId(s.id) ?? s;
 if (s.status !== 'pendente') return s;
 t.salvar({id:s.id, status:'processando', inicio:new Date().toISOString(), estacao:typeof svcCfg === 'function' ? (svcCfg().rotulo || '') : ''});
 const d = s.dados ?? {};
 try {
  let r;
  if (s.tipo === 'nfe') {
   let itens, pagamentos, vendaId = '', prevendaId = '', baixar = !!d.baixarEstoque, lancar = !!d.lancarVenda, cli = null;
   if (d.origem?.tipo === 'venda') {
    const v = tabela('vendas').porId(d.origem.id); if (!v) throw new Error('A venda pedida não existe nesta loja.');
    itens = itensDaVenda(v); pagamentos = (v.pagamentos ?? []).map(p => ({forma:CALC.formaDe(p), valor:p.valor})); vendaId = v.id; baixar = false; lancar = false;
    cli = tabela('pessoas').todos().find(p => soDigitos(p.cpf || p.documento) && soDigitos(p.cpf || p.documento) === soDigitos(v.clienteDoc)) ?? null;
   } else if (d.origem?.tipo === 'prevenda') {
    const sv = tabela('vendasSalvas').porId(d.origem.id); if (!sv) throw new Error('A pré-venda pedida não está mais aberta nesta loja.');
    itens = (sv.venda?.itens ?? []).filter(i => !i.cancelado).map(i => ({produto:porIdProduto(i.produtoId), qtd:i.qtd, preco:i.preco, desconto:Math.round(i.desconto || 0)})); prevendaId = sv.id;
    cli = tabela('pessoas').todos().find(p => soDigitos(p.cpf || p.documento) && soDigitos(p.cpf || p.documento) === soDigitos(sv.venda?.cliente?.doc)) ?? null;
   } else {
    const cods = new Map(todosProdutos().map(p => [String(p.codigo), p]));
    itens = (d.itens ?? []).map(i => ({produto:cods.get(String(i.codigo)), qtd:Number(i.qtd), preco:Math.round(i.preco), desconto:Math.round(i.desconto || 0)}));
   }
   if (itens.some(i => !i.produto)) throw new Error('Algum produto do pedido não existe no cadastro desta loja.');
   if (d.clienteId) cli = tabela('pessoas').porId(d.clienteId) ?? cli;
   const dest = cli ? {nome:cli.nome, documento:cli.cpf || cli.documento || '', ie:cli.ie || '', cep:cli.cep || '', logradouro:cli.endereco || '', numero:cli.numero || '', complemento:cli.complemento || '', bairro:cli.bairro || '', cidade:cli.cidade || '', uf:cli.uf || '', ibge:cli.ibge || '', telefone:cli.tel1 || cli.telefone || '', email:cli.email || ''} : (d.dest ?? {});
   const total = somar(itens, liquidoNota);
   if (!pagamentos || somar(pagamentos, x => x.valor) !== total) pagamentos = [{forma:d.forma || 'OUTROS', valor:total}];
   const n = await emitirNota({modelo:55, itens, dest, pagamentos, natOp:d.natOp || 'VENDA DE MERCADORIA', informacoes:d.informacoes || '', vendaId, prevendaId, baixarEstoque:baixar, lancarVenda:lancar});
   r = {status:n.status === 'autorizada' ? 'emitida' : 'erro', resultado:`NF-e ${n.numero}: ${n.cstat ?? ''} ${n.motivo ?? ''}`.trim(), notaId:n.id, numero:n.numero, chave:n.chave || ''};
  } else if (s.tipo === 'mdfe') {
   const notas = (d.notaIds ?? []).map(id => tabela('notasFiscais').porId(id)).filter(Boolean); if (!notas.length) throw new Error('As NF-e do pedido não estão nesta loja.');
   const pre = mdfeDasNotas(notas), cond = (d.condutores ?? []).map(c => { const f = c.id ? tabela('funcionarios').porId(c.id) : null; return {nome:f?.nome || c.nome, cpf:soDigitos(f?.cpf || c.cpf)}; });
   if (!cond.length || cond.some(c => c.cpf.length !== 11)) throw new Error('Motorista sem CPF no cadastro de funcionários.');
   if (!tabela('mdfeVeiculos').porId(d.tracaoId)) throw new Error('O veículo escolhido não está cadastrado nesta loja.');
   const m = tabela('mdfe').salvar({numero:proximoMdfe(), serie:1, status:'pendente', tracaoId:d.tracaoId, reboques:(d.reboques ?? []).filter(Boolean).slice(0, 3), condutores:cond, condutor:cond[0].nome, condutorCpf:cond[0].cpf, ...pre, ...(d.percurso ? {percurso:d.percurso} : {}), peso:Number(d.peso) || pre.peso, emitidoEm:new Date().toISOString(), pedidoCloud:s.id});
   if (!(Number(m.peso) > 0)) throw new Error('Informe o peso bruto da carga (os produtos não têm peso no cadastro).');
   const x = await emitirMdfe(m);
   r = {status:x.status === 'autorizado' ? 'emitida' : 'erro', resultado:`MDF-e ${x.numero}: ${x.cstat ?? ''} ${x.motivo ?? ''}`.trim(), mdfeId:x.id, numero:x.numero, chave:x.chave || ''};
  } else throw new Error('Tipo de pedido desconhecido: ' + s.tipo);
  if (typeof auditar === 'function') auditar('fiscal', 'Pedido da 2Kcloud emitido', `${r.resultado} · pedido de ${s.por || '?'}`);
  return t.salvar({id:s.id, ...r, fim:new Date().toISOString()});
 } catch (e) {
  if (typeof auditar === 'function') auditar('fiscal', 'Pedido da 2Kcloud com erro', `${s.tipo === 'nfe' ? 'NF-e' : 'MDF-e'} pedida por ${s.por || '?'}: ${e.message}`, {gravidade:'alta'});
  return t.salvar({id:s.id, status:'erro', resultado:e.message, fim:new Date().toISOString()});
 }
}
async function processarSolicitacoes() {
 if (processandoSolic) return 0; processandoSolic = true;
 try { let n = 0; for (const s of solicitacoesPendentes()) { await processarSolicitacao(s); n++; } return n; } finally { processandoSolic = false; }
}
// Emissão automática só no computador marcado (para duas máquinas não emitirem o mesmo pedido).
setInterval(() => { try { if (fiscalPonte().processarCloud && solicitacoesPendentes().length) processarSolicitacoes().then(n => { if (n) aviso(`${n} pedido(s) da 2Kcloud processado(s).`); }); } catch (e) { logErros.gravar('solicitacoes', e.message, e.stack); } }, 20000);
