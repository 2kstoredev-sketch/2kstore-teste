// Migração do RP Food (PostgreSQL) para a 2kStore, lendo o BACKUP direto no navegador, sem precisar do PostgreSQL.
// Aceita o backup do próprio RP (.backup em formato tar, solto ou dentro do .zip que o RP gera) e o backup "custom" do pg_dump/pgAdmin.
// O banco do RP usa nomes de coluna codificados (mat_003, cli_002...); o mapeamento fica todo em rpMontar.
const RP_TABELAS = ['empresas', 'materiais', 'categoria', 'unidades', 'setor_estoque_material', 'clientes', 'bairro', 'cidades', 'estados', 'fornecedor', 'creceber', 'cpagar'];

// ---------- RP Food → 2kStore ----------
function rpMontar(pg) {
 if (!pg.tem('materiais') || !pg.tem('empresas')) throw new ErroOperacao('Este backup do PostgreSQL não é do RP Food.', 'Por enquanto leio backups do RP Food. Para outros sistemas, exporte os cadastros em Excel/CSV e use a importação por planilha.');
 const t = n => pg.tabela(n), num = v => (v === null || v === undefined || v === '' ? 0 : Number(v)) || 0, sim = v => v === 't' || v === 'true';
 const d = s => ksTxt(s).replace(/\D/g, ''), dig = s => { const x = d(s); return x.length === 11 || x.length === 14 ? x : ''; };
 const tel = s => { const x = ksTxt(s); return /^\(?0+\)?[\s0-]*$/.test(x) ? '' : x; };
 const data = s => ksTxt(s).slice(0, 10);
 // Banco com mais de uma empresa (filial): usa a que tem mais produtos; as outras ficam para uma importação separada.
 const emps = t('empresas'), cont = new Map(); for (const m of t('materiais')) cont.set(m.emp_001, (cont.get(m.emp_001) ?? 0) + 1);
 const empId = [...cont.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? emps[0]?.emp_001, daEmp = (l, c = 'emp_001') => l.filter(x => x[c] === null || x[c] === undefined || x[c] === empId);
 const cats = new Map(daEmp(t('categoria')).map(c => [c.cat_001, ksTxt(c.cat_002)])), uns = new Map(daEmp(t('unidades')).map(u => [u.uni_001, ksTxt(u.uni_003)]));
 const ufs = new Map(t('estados').map(e => [e.est_001, ksTxt(e.est_003)])), cids = new Map(t('cidades').map(c => [c.cid_001, c]));
 const bairros = new Map(daEmp(t('bairro')).map(b => [b.bai_001, ksTxt(b.bai_002)]));
 const est = new Map(); for (const e of daEmp(t('setor_estoque_material'), 'id_empresa')) est.set(e.id_material, (est.get(e.id_material) ?? 0) + num(e.quantidade));
 const r3 = v => Math.round(v * 1000) / 1000;
 const produtos = [], extras = new Map(), tamNativo = typeof moduloAtivo === 'function' && moduloAtivo('tamanhos');
 const DIA_RP = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
 for (const m of daEmp(t('materiais'))) {
  const desc = ksTxt(m.mat_003); if (!desc) continue;
  const codigo = ksTxt(m.mat_004) || ksTxt(m.mat_001), barras = /^\d{8,14}$/.test(ksTxt(m.mat_002)) ? ksTxt(m.mat_002) : '';
  const base = {codigo, descricao:desc, barras, referencia:'', precoVarejo:num(m.mat_008), custo:num(m.mat_012) || '', estoque:r3(est.get(m.mat_001) ?? 0),
   unidade:uns.get(m.uni_001) || 'UN', categoria:cats.get(m.cat_001) ?? '', setor:num(m.mat_021) > 0 ? `Produção ${num(m.mat_021)}` : '', marca:'',
   ncm:d(m.ncm), cest:d(m.cest), ativo:m.sit_001 === '3' ? 'N' : 'S', validadeDias:num(m.dias_validade) || '', balanca:sim(m.b_peso_balanca) ? 'S' : 'N', precoVariavel:sim(m.b_exige_alterar_preco_venda) ? 'S' : 'N'};
  produtos.push(base);
  const ext = {};
  // Dias de venda e happy hour do RP (materiais.nao_dia_* e hh_*): vão para os mesmos recursos da 2kStore.
  if (DIA_RP.some(dd => sim(m['nao_dia_' + dd]))) ext.diasVenda = Object.fromEntries(DIA_RP.map((dd, i) => ['d' + i, !sim(m['nao_dia_' + dd])]));
  if (sim(m.hh_ativar) && num(m.hh_valor) > 0 && num(m.hh_valor) < base.precoVarejo) {
   const hora = v => ksTxt(v).slice(0, 5) || '00:00';
   ext.hh = {ativo:true, modo:'preco', preco:num(m.hh_valor), pct:0, ini:hora(m.hh_inicial), fim:hora(m.hh_final), ...Object.fromEntries(DIA_RP.map((dd, i) => ['d' + i, sim(m['hh_dia_' + dd])])),
    pdv:sim(m.hh_tipo_balcao) || sim(m.hh_tipo_pdv), mesa:sim(m.hh_tipo_mesa), comanda:sim(m.hh_tipo_comanda), delivery:sim(m.hh_tipo_delivery)};
  }
  // Pizza por tamanho: com o recurso "Pizza e produtos por tamanho" ligado, os tamanhos ficam DENTRO do produto (como no RP).
  // Desligado, cada outro tamanho com preço vira um produto "NOME (Tamanho)".
  if (sim(m.b_venda_tamanho) && tamNativo) {
   const tam = {}; for (const [k, sig] of [['p', 'P'], ['m', 'M'], ['g', 'G'], ['gg', 'GG'], ['extra', 'EX']]) { const v = num(m['valor_tam_' + k]); if (v > 0) tam[sig] = {nome:ksTxt(m['tamanho_' + k]), preco:Math.round(v * 100)}; }
   if (Object.keys(tam).length) { ext.tamanhos = tam; ext.tamanhoPadrao = tam[ksTxt(m.tamanho_padrao).toUpperCase()] ? ksTxt(m.tamanho_padrao).toUpperCase() : Object.keys(tam)[0];
    if (ext.hh) { ext.hh.modo = 'pct'; ext.hh.pct = Math.round((1 - ext.hh.preco / base.precoVarejo) * 100); ext.hh.preco = 0; } }
  }
  if (ext.hh) ext.hh.preco = Math.round(ext.hh.preco * 100);
  if (Object.keys(ext).length) extras.set(codigo, ext);
  if (sim(m.b_venda_tamanho) && !tamNativo) for (const [k, sig] of [['p', 'P'], ['m', 'M'], ['g', 'G'], ['gg', 'GG'], ['extra', 'EX']]) {
   const v = num(m['valor_tam_' + k]); if (!(v > 0) || (v === base.precoVarejo && ksTxt(m.tamanho_padrao).toUpperCase() === sig)) continue;
   if (v === base.precoVarejo && !ksTxt(m.tamanho_padrao)) continue;
   produtos.push({...base, codigo:`${codigo}-${sig}`, descricao:`${desc} (${ksTxt(m['tamanho_' + k]) || sig})`, barras:'', precoVarejo:v, estoque:0});
  }
 }
 const cidade = (id, txt) => ksTxt(txt) || ksTxt(cids.get(id)?.cid_002), uf = (id, txt) => ksTxt(txt) || ufs.get(cids.get(id)?.est_001) || '';
 const cliRP = daEmp(t('clientes')), cliPorId = new Map(cliRP.map(c => [c.cli_001, c]));
 const clientes = cliRP.filter(c => ksTxt(c.cli_002) && !(/^consumidor( final)?$/i.test(ksTxt(c.cli_002)) && !dig(c.cli_004))).map(c => {
  const doc = dig(c.cli_004), pj = c.tipo_pessoa === 'J' || doc.length === 14, cel = tel(c.celular1) || tel(c.fone_zap);
  return {codigo:ksTxt(c.cli_001), nome:ksTxt(c.cli_002), fantasia:ksTxt(c.cli_003), cpf:doc, rg:pj ? '' : ksTxt(c.cli_005), ie:pj ? ksTxt(c.cli_005) : '', nascimento:data(c.data_nascimento),
   tel1:cel || tel(c.cli_012), telefone:cel ? tel(c.cli_012) : tel(c.cli_013), email:ksTxt(c.email), cep:d(c.cep_002), endereco:ksTxt(c.cep_004), numero:ksTxt(c.cli_008), complemento:ksTxt(c.cli_007) || ksTxt(c.cli_009),
   bairro:ksTxt(c.cep_003) || bairros.get(c.bai_001) || '', cidade:cidade(c.cid_001, c.cidade_desc), uf:uf(c.cid_001, c.uf), ibge:ksTxt(cids.get(c.cid_001)?.cid_003), limiteCredito:num(c.limite_credito) || '', obs:ksTxt(c.observacao)};
 });
 const forRP = daEmp(t('fornecedor'), 'id_empresa'), forPorId = new Map(forRP.map(f => [f.id_fornecedor, f]));
 const fornecedores = forRP.filter(f => ksTxt(f.razao_social) || ksTxt(f.nome_fantasia)).map(f => ({codigo:ksTxt(f.id_fornecedor), nome:ksTxt(f.razao_social) || ksTxt(f.nome_fantasia), cpf:dig(f.cnpj) || dig(f.cpf), rg:ksTxt(f.inscricao_estadual),
  contato1:tel(f.telefone1) || tel(f.celular1), contato2:tel(f.telefone2) || tel(f.celular2), email:ksTxt(f.email), cep:d(f.endereco_cep), endereco:ksTxt(f.endereco_logradouro), numero:ksTxt(f.endereco_numero), complemento:ksTxt(f.endereco_complemento),
  bairro:ksTxt(f.endereco_bairro), cidade:cidade(f.id_cidade, f.endereco_cidade), uf:uf(f.id_cidade, f.endereco_uf)}));
 // Títulos em aberto: não cancelados e com saldo (valor total − valor pago).
 const titulos = (lista, idc) => daEmp(lista, 'id_empresa').filter(x => !ksTxt(x.data_cancelamento) && ksTxt(x.data_vencimento)).map(x => {
  const valor = Math.round((num(x.valor_total) || num(x.valor)) * 100) / 100, pago = Math.min(valor, Math.round(num(x.valor_pago) * 100) / 100);
  return {x, valor, pago, titulo:[ksTxt(x.documento) || ksTxt(x.descricao) || `RP conta ${x[idc]}`, x.parcela_nota ? `parcela ${x.parcela_nota}` : ''].filter(Boolean).join(' · ')};
 }).filter(r => r.valor - r.pago > 0.004);
 const receber = titulos(t('creceber'), 'id_creceber').map(({x, valor, pago, titulo}) => {
  const c = cliPorId.get(x.id_cliente) ?? {};
  return {cliente:ksTxt(c.cli_002) || `Cliente ${x.id_cliente ?? ''}`, clienteDoc:dig(c.cli_004), titulo:titulo + (x.id_venda ? ` (venda ${x.id_venda})` : ''), emissao:data(x.data), vencimento:data(x.data_vencimento), valor, pago:pago || ''};
 });
 const pagar = titulos(t('cpagar'), 'id_cpagar').map(({x, valor, pago, titulo}) => {
  const f = forPorId.get(x.id_fornecedor) ?? {};
  return {fornecedor:ksTxt(f.nome_fantasia) || ksTxt(f.razao_social) || ksTxt(x.descricao) || `Fornecedor ${x.id_fornecedor ?? ''}`, titulo, tipo:'', emissao:data(x.data), vencimento:data(x.data_vencimento), valor, pago:pago || ''};
 });
 const emp = emps.find(e => e.emp_001 === empId) ?? emps[0] ?? {};
 return {produtos, clientes, fornecedores, receber, pagar, extrasProduto:extras, loja:{nome:ksTxt(emp.emp_002), fantasia:ksTxt(emp.emp_003), cnpj:d(emp.emp_004), cidade:ksTxt(cids.get(emp.cid_001)?.cid_002), uf:ufs.get(cids.get(emp.cid_001)?.est_001) ?? ''},
  unidades:uns.size, secoes:cats.size, empresas:emps.length};
}
