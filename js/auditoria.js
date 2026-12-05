'use strict';
// Auditoria: tudo o que importa no caixa, na mesa, no estoque, nos cadastros, no fiscal e no financeiro fica registrado
// (quem, quando, em qual caixa, o quê, antes e depois, motivo e quem autorizou). A tabela "auditoria" sobe para o servidor
// e para a 2Kcloud, e o 2K Service avisa o dono e o gerente pelo WhatsApp, Telegram ou e-mail (Integrações › 2K Service).
//
// Também ficam aqui as permissões por cargo (Configurações › Permissões do PDV / da mesa / do servidor) e a liberação
// por senha do gerente quando o operador não tem a permissão.

const CATEGORIAS_AUDITORIA = {caixa:'Caixa', venda:'Vendas', mesa:'Mesa, comanda e delivery', estoque:'Estoque', cadastro:'Cadastros e preços', fiscal:'Notas fiscais', financeiro:'Financeiro', acesso:'Acesso e permissões'};
let auditandoAgora = false; // evita auditar a própria gravação da auditoria
function auditar(categoria, acao, detalhe = '', extra = {}) {
 if (auditandoAgora) return null;
 auditandoAgora = true;
 try {
  const u = typeof sessaoAtual === 'function' ? sessaoAtual() : null;
  return tabela('auditoria').salvar({em:new Date().toISOString(), categoria, acao, detalhe:String(detalhe).slice(0, 1000), usuario:typeof nomeUsuario === 'function' ? nomeUsuario() : '', usuarioId:u?.id ?? '',
   caixa:typeof caixaNumero === 'function' ? caixaNumero() : '', estacao:typeof svcCfg === 'function' ? (svcCfg().rotulo || svcCfg().estacao || '') : '', ...extra});
 } catch (e) { try { logErros.gravar('auditoria', e.message, e.stack); } catch {} return null; }
 finally { auditandoAgora = false; }
}
const fmtVal = c => brl(Math.round(Number(c) || 0));
const nomeProd = id => (typeof porIdProduto === 'function' ? porIdProduto(id) : null)?.descricao ?? '';
// Diferença entre os itens de duas vendas (alteração de venda): o que saiu, o que entrou e o que mudou de quantidade ou preço.
function diferencaItens(antes = [], depois = []) {
 const chave = i => i.produtoId + '|' + i.preco, A = new Map(), D = new Map();
 for (const i of antes) A.set(chave(i), {...i, qtd:(A.get(chave(i))?.qtd || 0) + i.qtd});
 for (const i of depois) D.set(chave(i), {...i, qtd:(D.get(chave(i))?.qtd || 0) + i.qtd});
 const removidos = [], adicionados = [], alterados = [];
 for (const [k, i] of A) { const d = D.get(k); if (!d) removidos.push({descricao:i.descricao, qtd:i.qtd, preco:i.preco}); else if (d.qtd !== i.qtd) alterados.push({descricao:i.descricao, de:i.qtd, para:d.qtd, preco:i.preco}); }
 for (const [k, i] of D) if (!A.has(k)) adicionados.push({descricao:i.descricao, qtd:i.qtd, preco:i.preco});
 return {removidos, adicionados, alterados};
}
const textoDiferenca = d => [...d.removidos.map(i => `− ${fmtNum(i.qtd, 3)}x ${i.descricao}`), ...d.adicionados.map(i => `+ ${fmtNum(i.qtd, 3)}x ${i.descricao}`), ...d.alterados.map(i => `${i.descricao}: ${fmtNum(i.de, 3)} → ${fmtNum(i.para, 3)}`)].join('; ');

// Regras: olham a gravação (antes e depois) e registram o que interessa ao dono.
const PRECOS_AUDIT = [['precoVarejo', 'varejo'], ['precoAtacado', 'atacado'], ['preco3', 'preço 3'], ['custo', 'custo'], ['precoOferta', 'oferta']];
function regrasAuditoria(op, nome, r, a) {
 if (nome === 'auditoria' || globalThis.migracaoEmLote) return; // migração: um registro só na auditoria, com o resumo
 if (op === 'remover') {
  const rot = {produtos:'Produto excluído', pessoas:'Cliente excluído', funcionarios:'Funcionário excluído', formasPagamento:'Forma de pagamento excluída', contasReceber:'Conta a receber excluída', contasPagar:'Conta a pagar excluída', vendasSalvas:null, contaItens:null}[nome];
  if (rot && a) auditar(nome === 'contasReceber' || nome === 'contasPagar' ? 'financeiro' : 'cadastro', rot, a.descricao || a.nome || a.titulo || a.id, {tabela:nome, registro:a.id});
  return;
 }
 if (nome === 'vendas') {
  if (!a && r.status === 'concluida') {
   const desc = Math.round(Number(r.desconto) || 0) + Math.round(Number(r.descTotal) || 0);
   if (desc > 0) auditar('venda', 'Desconto na venda', `Venda ${r.numero}: desconto de ${fmtVal(desc)} (total ${fmtVal(r.total)})`, {tabela:'vendas', registro:r.id, valor:desc});
   if ((r.cancelados ?? []).length) auditar('venda', 'Item cancelado na venda', `Venda ${r.numero}: ${r.cancelados.map(c => `${fmtNum(c.qtd, 3)}x ${c.descricao} (${fmtVal(c.valor)})${c.usuario ? ' por ' + c.usuario : ''}`).join('; ')}`, {tabela:'vendas', registro:r.id, valor:somar(r.cancelados, c => c.valor || 0)});
   if (r.clienteNome || r.clienteDoc) auditar('venda', 'Cliente na venda', `Venda ${r.numero}: ${r.clienteNome || ''} ${r.clienteDoc || ''}`.trim(), {tabela:'vendas', registro:r.id});
   const prazo = (r.pagamentos ?? []).filter(p => /prazo|fiado|credi[áa]rio|conta|boleto/i.test(`${p.tipo} ${p.forma}`) && !/cart/i.test(`${p.tipo} ${p.forma}`));
   if (prazo.length) auditar('financeiro', 'Venda a prazo (fiado)', `Venda ${r.numero}: ${prazo.map(p => `${p.forma} ${fmtVal(p.valor)}`).join(', ')} para ${r.clienteNome || 'cliente não informado'}`, {tabela:'vendas', registro:r.id, valor:somar(prazo, p => p.valor)});
   if (r.alteracao) auditar('venda', 'Venda alterada', `Venda ${r.alteracao.de} virou a venda ${r.numero}. Motivo: ${r.alteracao.motivo || '—'}. ${textoDiferenca(r.alteracao)}${r.alteracao.autorizadoPor ? ` · autorizado por ${r.alteracao.autorizadoPor}` : ''}`, {tabela:'vendas', registro:r.id, valor:r.total - (r.alteracao.totalAntes || 0), gravidade:'alta'});
  }
  if (r.status === 'cancelada' && a?.status !== 'cancelada') auditar('venda', a ? 'Venda cancelada' : 'Venda cancelada antes de finalizar', `Venda ${r.numero ?? ''}: ${fmtVal(r.total)} · motivo: ${r.motivo || '—'}${r.autorizadoPor ? ' · autorizado por ' + r.autorizadoPor : ''}`, {tabela:'vendas', registro:r.id, valor:r.total, gravidade:'alta'});
  return;
 }
 if (nome === 'caixas') {
  if (!a && r.aberto) return auditar('caixa', 'Caixa aberto', `Caixa ${r.caixa} · fundo ${fmtVal(r.abertura)}`, {tabela:'caixas', registro:r.id});
  if (a?.aberto && r.aberto === false) return auditar('caixa', 'Caixa fechado', `Caixa ${r.caixa}${r.diferenca ? ` · DIFERENÇA de ${fmtVal(r.diferenca)}` : ' · sem diferença'}`, {tabela:'caixas', registro:r.id, valor:r.diferenca || 0, gravidade:r.diferenca ? 'alta' : 'normal'});
  if (a && a.aberto === false && r.aberto) { const ult = (r.reaberturas ?? []).at(-1); return auditar('caixa', 'Caixa reaberto', `Caixa ${r.caixa} de ${dataHoraBr(r.data)} · motivo: ${ult?.motivo || '—'}${ult?.autorizadoPor ? ' · autorizado por ' + ult.autorizadoPor : ''}`, {tabela:'caixas', registro:r.id, gravidade:'alta'}); }
  return;
 }
 if (nome === 'caixaMov' && !a) return auditar('caixa', {sangria:'Sangria', reforco:'Suprimento (reforço)', devolucao:'Devolução em dinheiro'}[r.tipo] ?? 'Movimento de caixa', `${fmtVal(r.valor)} · ${r.forma || ''} · ${r.motivo || ''}${r.autorizadoPor && r.autorizadoPor !== r.usuario ? ' · autorizado por ' + r.autorizadoPor : ''}`, {tabela:'caixaMov', registro:r.id, valor:r.valor});
 if (nome === 'produtos') {
  if (!a) return auditar('cadastro', 'Produto cadastrado', `${r.codigo} · ${r.descricao} · ${fmtVal(r.precoVarejo)}`, {tabela:'produtos', registro:r.id});
  const mud = PRECOS_AUDIT.filter(([k]) => (Number(a[k]) || 0) !== (Number(r[k]) || 0)).map(([k, t]) => `${t} ${fmtVal(a[k])} → ${fmtVal(r[k])}`);
  if (mud.length) auditar('cadastro', 'Preço alterado', `${r.codigo} · ${r.descricao}: ${mud.join(', ')}`, {tabela:'produtos', registro:r.id});
  if (a.ativo !== false && r.ativo === false) auditar('cadastro', 'Produto desativado', `${r.codigo} · ${r.descricao}`, {tabela:'produtos', registro:r.id});
  return;
 }
 if (nome === 'movEstoque' && !a && !['venda', 'cancelamento', 'devolucao', 'transferencia'].includes(r.tipo)) {
  return auditar('estoque', {ajuste:'Ajuste manual de estoque', perda:'Perda / quebra', entrada:'Entrada de estoque', inventario:'Inventário'}[r.tipo] ?? 'Movimento de estoque', `${r.descricao}: ${r.qtd > 0 ? '+' : ''}${fmtNum(r.qtd, 3)} (saldo ${fmtNum(r.saldo, 3)}) · ${r.motivo || ''}`, {tabela:'movEstoque', registro:r.id});
 }
 if (nome === 'movEstoque' && !a && r.tipo === 'transferencia') return auditar('estoque', 'Transferência de estoque', `${r.descricao}: ${fmtNum(r.qtd, 3)} · ${r.motivo || ''}`, {tabela:'movEstoque', registro:r.id});
 if (nome === 'notasEntrada' && !a) return auditar('estoque', 'Entrada de nota', `NF ${r.numero || ''} · ${r.fornecedor || r.nome || ''} · ${fmtVal(r.total)}`, {tabela:'notasEntrada', registro:r.id, valor:r.total});
 if (nome === 'notasEntrada' && a && r.status === 'cancelada' && a.status !== 'cancelada') return auditar('estoque', 'Entrada de nota cancelada', `NF ${r.numero || ''} · ${r.fornecedor || ''}`, {tabela:'notasEntrada', registro:r.id, gravidade:'alta'});
 if (nome === 'notasFiscais' && a && a.status !== r.status && ['cancelada', 'rejeitada', 'contingencia'].includes(r.status)) return auditar('fiscal', {cancelada:'Nota fiscal cancelada', rejeitada:'Nota fiscal rejeitada', contingencia:'NFC-e em contingência'}[r.status], `${r.modelo === 55 ? 'NF-e' : 'NFC-e'} ${r.numero} · ${fmtVal(r.total)} · ${r.motivoCancelamento || r.motivo || ''}`, {tabela:'notasFiscais', registro:r.id, gravidade:r.status === 'cancelada' ? 'alta' : 'normal'});
 if (nome === 'contasReceber' && !a) return auditar('financeiro', 'Conta a receber gerada', `${r.cliente || ''} · ${r.titulo || ''} · ${fmtVal(r.valor)} · vence ${dataBr(r.vencimento)}`, {tabela:'contasReceber', registro:r.id, valor:r.valor});
 if (nome === 'contaItens' && a) { // mesa, comanda, delivery
  if (!a.cancelado && r.cancelado && r.transferidoPara) return; // transferência: registrada pela tabela contaTransf
  if (!a.cancelado && r.cancelado) return auditar('mesa', 'Item cancelado (mesa/comanda)', `${fmtNum(r.qtd, 3)}x ${r.descricao} · ${fmtVal(Math.round(r.qtd * r.preco))}${r.motivoCancelamento ? ' · ' + r.motivoCancelamento : ''}${r.canceladoPor ? ' · por ' + r.canceladoPor : ''}`, {tabela:'contaItens', registro:r.id, valor:Math.round(r.qtd * r.preco)});
  return;
 }
 if (nome === 'contaTransf' && !a) return auditar('mesa', r.produto === '(conta inteira)' ? 'Contas juntadas' : 'Item transferido', `${r.de} → ${r.para}${r.qtd ? ` · ${fmtNum(r.qtd, 3)}x ${r.produto}` : ''}${r.justificativa ? ' · ' + r.justificativa : ''}${r.autorizadoPor && r.autorizadoPor !== r.operador ? ' · autorizado por ' + r.autorizadoPor : ''}`, {tabela:'contaTransf', registro:r.id});
 if (nome === 'contas' && a && a.preFechada && !r.preFechada && r.status === 'aberta') return auditar('mesa', 'Pré-fechamento retirado', `${r.tipo} ${r.numero}`, {tabela:'contas', registro:r.id});
 if (nome === 'contas' && a && a.status !== 'aberta' && r.status === 'aberta') return auditar('mesa', 'Mesa/comanda reaberta', `${r.tipo} ${r.numero}`, {tabela:'contas', registro:r.id, gravidade:'alta'});
 if (nome === 'usuarios') {
  if (!a) return auditar('acesso', 'Usuário criado', `${r.nome} (${r.usuario}) · perfil ${r.perfil}${r.cargo ? ' · cargo ' + r.cargo : ''}`, {tabela:'usuarios', registro:r.id});
  const m = [a.perfil !== r.perfil && `perfil ${a.perfil} → ${r.perfil}`, (a.cargo || '') !== (r.cargo || '') && `cargo ${a.cargo || '—'} → ${r.cargo || '—'}`, a.ativo !== false && r.ativo === false && 'desativado', a.hash !== r.hash && 'senha trocada'].filter(Boolean);
  if (m.length) return auditar('acesso', 'Usuário alterado', `${r.nome}: ${m.join(', ')}`, {tabela:'usuarios', registro:r.id, gravidade:m.includes('senha trocada') ? 'normal' : 'alta'});
  return;
 }
 if (nome === 'deliveryPedidos' && a && a.status !== 'cancelado' && r.status === 'cancelado') return auditar('mesa', 'Delivery cancelado', `Pedido ${r.numero} · ${r.clienteNome || ''} · ${r.motivo || ''}`, {tabela:'deliveryPedidos', registro:r.id, gravidade:'alta'});
}
ganchosTabela.push(regrasAuditoria);

// ---------- permissões por cargo e liberação pelo gerente ----------
// Sem configuração: Diretoria, Gerente e administrador podem tudo; o operador pode tudo, menos o que está em SENSIVEIS.
const SENSIVEIS = {pdv:['Cancelar venda', 'Reabrir venda', 'Reabrir caixa', 'Alterar venda', 'Liberar acima do limite de crédito'], mesa:['Reabrir mesa'], servidor:['Excluir produtos', 'Gerenciar usuários']};
function cargoDoUsuario(u) { return u?.cargo || (u?.perfil === 'gerente' ? 'Gerente' : u?.perfil === 'admin' ? 'Diretoria' : 'Operador'); }
function usuarioPermite(u, grupo, item) {
 if (!u) return false;
 if (u.perfil === 'admin' || u.codigo === 0) return true;
 const cargo = cargoDoUsuario(u), salvo = armazem.ler('2kstore.perm.' + grupo, null);
 if (salvo && Array.isArray(salvo[cargo])) return salvo[cargo].includes(item);
 if (['Diretoria', 'Gerente'].includes(cargo)) return true;
 return !(SENSIVEIS[grupo] ?? []).includes(item);
}
const permite = (grupo, item) => usuarioPermite(typeof sessaoAtual === 'function' ? sessaoAtual() : null, grupo, item);
// Pede a senha de quem pode (gerente, supervisor) quando o usuário atual não tem a permissão. Devolve o nome de quem autorizou, ou null.
async function liberar(grupo, item, detalhe = '') {
 if (permite(grupo, item)) return nomeUsuario();
 const ui = typeof janelaPdv === 'function' && typeof pdv !== 'undefined' && pdv.aberto ? 'pdv' : 'ret';
 const corpo = `<p>${esc(nomeUsuario())} não tem permissão para <b>${esc(item.toLowerCase())}</b>.${detalhe ? '<br>' + esc(detalhe) : ''}</p><p>Peça para o gerente digitar o usuário e a senha dele.</p><label>Usuário<input name="u" autocomplete="off" autofocus></label><label>Senha<input name="s" type="password" autocomplete="off"></label>`;
 for (let tent = 0; tent < 3; tent++) {
  const v = ui === 'pdv' ? await janelaPdv({titulo:'Liberação do gerente', ok:'Liberar', corpo}) : await new Promise(ok => { const u = prompt(`Liberação do gerente para: ${item}\nUsuário do gerente:`); if (!u) return ok(null); const s = prompt('Senha:'); ok(s == null ? null : {u, s}); });
  if (!v) { auditar('acesso', 'Liberação não feita', `${item}${detalhe ? ' · ' + detalhe : ''}`, {gravidade:'normal'}); return null; }
  const g = tabela('usuarios').todos().find(x => x.ativo !== false && (norm(x.usuario) === norm(v.u) || String(x.codigo) === String(v.u).trim()));
  if (g && await conferirSenha(g, v.s) && usuarioPermite(g, grupo, item)) { auditar('acesso', 'Liberação do gerente', `${item} liberado por ${g.nome} para ${nomeUsuario()}${detalhe ? ' · ' + detalhe : ''}`, {autorizadoPor:g.nome}); return g.nome; }
  auditar('acesso', 'Senha de liberação recusada', `${item} · tentativa com o usuário "${String(v.u).slice(0, 30)}"`, {gravidade:'alta'});
  if (ui === 'pdv') msgPdv('Usuário, senha ou permissão inválidos.', true); else aviso('Usuário, senha ou permissão inválidos.', true);
 }
 return null;
}
