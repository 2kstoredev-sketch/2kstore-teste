"""Taxas por forma e por parcela, agenda de recebíveis, crédito loja parcelado e relatórios com e sem taxa.
python3 testes/t_taxas.py /caminho/2kstore"""
import sys
from playwright.sync_api import sync_playwright
RAIZ = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/2kstore'
erros = []
def ok(c, t):
    print(('OK   ' if c else 'FALHA'), t)
    if not c: erros.append(t)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width':1280, 'height':850})
    pg.on('pageerror', lambda e: erros.append('pageerror: ' + str(e)))
    pg.goto(f'file://{RAIZ}/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1500); pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()"); pg.wait_for_timeout(300)
    # cadastro da forma pela tela (aba Taxas e recebimento)
    pg.evaluate("location.hash='#vendas/formas-de-pagamento'"); pg.wait_for_timeout(500)
    ok('Taxas e recebimento' in pg.evaluate("cadastros.formasPagamento.campos.map(c=>c.aba).join(',')"), 'aba Taxas e recebimento no cadastro da forma')
    pg.evaluate("""()=>{ const fs = tabela('formasPagamento').todos(), cr = fs.find(f=>/CREDITO/.test(f.descricao)), pix = fs.find(f=>f.descricao==='PIX'), loja = fs.find(f=>/LOJA/.test(f.descricao));
      tabela('formasPagamento').salvar({id:cr.id, taxaPct:2.99, prazoDias:30, parcelasMax:12, taxasParcelas:'2=4,59; 3=5,29', recebeParcelado:true, contaDestino:'Stone'});
      tabela('formasPagamento').salvar({id:pix.id, taxaPct:0.99, prazoDias:0});
      tabela('formasPagamento').salvar({id:loja.id, geraReceber:true, parcelasMax:3, intervaloParcelas:30});
      tabela('pessoas').salvar({id:'C1', nome:'JHONNY', cpf:'52998224725', cliente:true, prazoDias:15, limiteCredito:0});
      tabela('produtos').salvar({id:'P1', codigo:'1', descricao:'JOGO DE CAMA', precoVarejo:30000, custo:15000, ativo:true, estoque:10, flags:{}, componentes:[]}); }""")
    pg.evaluate("""()=>{ pdv.caixa = tabela('caixas').salvar({data:new Date().toISOString(), caixa:caixaNumero(), operador:'X', abertura:0, aberto:true});
      const fs = tabela('formasPagamento').todos(), f = d => fs.find(x => d.test(x.descricao));
      pdv.venda = {...novaVendaPdv(), itens:[{uid:'1', produtoId:'P1', codigo:'1', descricao:'JOGO DE CAMA', qtd:2, preco:30000, desconto:0}], cliente:{doc:'52998224725', nome:'JHONNY'}};
      window.__v = gravarVendaPdv({lanc:[{forma:f(/CREDITO/), recebido:30000, parcelas:3}, {forma:f(/^PIX$/), recebido:10000, parcelas:1}, {forma:f(/LOJA/), recebido:20000, parcelas:2}], troco:0}, false); }""")
    v = pg.evaluate("window.__v"); cr, px, lj = v['pagamentos']
    ok(cr['taxa'] == 1587 and cr['liquido'] == 28413 and cr['parcelas'] == 3 and len(cr['recebimentos']) == 3 and cr['recebido'] == 0, f"crédito 3x: taxa 5,29% = {cr['taxa']}, 3 recebimentos")
    ok(px['taxa'] == 99 and px['recebido'] == 9901, f"Pix com taxa 0,99% cai na hora líquido: {px['recebido']}")
    ok(lj['taxa'] == 0, 'crédito loja sem taxa')
    cr_ = pg.evaluate("tabela('contasReceber').todos().filter(c => c.vendaId === window.__v.id)")
    ok(len(cr_) == 2 and cr_[0]['valor'] + cr_[1]['valor'] == 20000 and cr_[0]['clienteId'] == 'C1' and 'parcela 1/2' in cr_[0]['titulo'], 'crédito loja: 2 contas a receber do cliente')
    ok(pg.evaluate("somaDias(hoje(), 15)") == cr_[0]['vencimento'] and pg.evaluate("somaDias(hoje(), 45)") == cr_[1]['vencimento'], 'vencimentos: prazo do cliente e depois 30 dias')
    r = pg.evaluate("(()=>{ periodoRel.de='2000-01-01'; periodoRel.ate='2100-01-01'; return relatoriosCatalogo.find(x=>x.id==='formas-taxas').gerar(); })()")
    linha = [l for l in r['linhas'] if 'CREDITO' in str(l[0])][0]
    ok(linha[2] == 30000 and linha[3] == 1587 and linha[4] == 28413, 'relatório formas com e sem taxa: ' + str(linha))
    ag = pg.evaluate("(()=>{ periodoRel.de='2000-01-01'; periodoRel.ate='2100-01-01'; return relatoriosCatalogo.find(x=>x.id==='agenda-recebiveis').gerar().linhas; })()")
    ok(sum(1 for l in ag if 'CREDITO' in l[1]) == 3, 'agenda de recebíveis com as 3 parcelas do crédito')
    ok(pg.evaluate("CALC.taxasDaForma({taxaPct:2.99, parcelasMax:12, taxasParcelas:'2=4,59'}, 10000, 13).parcelas") == 12, 'parcelas limitadas ao máximo da forma')
    b.close()
print('\nERROS:', erros if erros else 'nenhum')
