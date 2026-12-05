"""Taxa de serviço da mesa/comanda: entra na conta (Configurações › Mesa), aparece no total, na pré-conta e no cupom;
tirar pede motivo e permissão e fica na auditoria; a conta aberta pelo QR do 2Kclick sem taxa não cobra; o PDV recalcula.
python3 testes/t_taxa_servico.py /caminho/2kstore [pasta-prints]"""
import sys
from playwright.sync_api import sync_playwright
RAIZ = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/2kstore'
SAIDA = sys.argv[2] if len(sys.argv) > 2 else None
erros = []
def ok(c, t):
    print(('OK   ' if c else 'FALHA'), t)
    if not c: erros.append(t)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width':1280, 'height':850})
    pg.on('pageerror', lambda e: erros.append('pageerror: ' + str(e)))
    pg.goto(f'file://{RAIZ}/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1500); pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()"); pg.wait_for_timeout(300)
    pg.evaluate("""()=>{ tabela('produtos').salvar({id:'P1', codigo:'1', descricao:'PICANHA NA CHAPA', precoVarejo:8990, custo:3000, ativo:true, estoque:10, flags:{}, componentes:[]});
      tabela('produtos').salvar({id:'P2', codigo:'2', descricao:'REFRIGERANTE LATA', precoVarejo:700, custo:300, ativo:true, estoque:50, flags:{}, componentes:[]});
      window.liberar = async () => 'Gerente'; window.janelaPdv = async o => ({m:'Cliente pediu'}); }""")
    # Padrão das Configurações da mesa: taxa ligada, 10%
    pg.evaluate("""()=>{ const c = garantirContaSalao('mesa', '5'); lancarItemSalao(c, porIdProduto('P1'), 1, '', 'Ana'); lancarItemSalao(c, porIdProduto('P2'), 2, '', 'Ana'); }""")
    c = pg.evaluate("contaSalao('mesa','5')")
    ok(c['consumo'] == 10390 and c['servicoPct'] == 10 and c['servico'] == 1039 and c['total'] == 11429, 'mesa 5: consumo R$ 103,90 + 10% = R$ 114,29 (padrão das Configurações da mesa)')
    pg.evaluate("armazem.gravar('2kstore.cfg.mesa', {...cfgLer('mesa'), taxaPct:12})")
    ok(pg.evaluate("contaSalao('mesa','5').servico") == 1247, 'percentual das Configurações da mesa (12%)')
    pg.evaluate("armazem.gravar('2kstore.cfg.mesa', {...cfgLer('mesa'), taxaServico:false})")
    ok(pg.evaluate("contaSalao('mesa','5').total") == 10390, 'taxa desligada: só o consumo')
    pg.evaluate("armazem.gravar('2kstore.cfg.mesa', {...cfgLer('mesa'), taxaServico:true, taxaPct:10})")
    # Tela da conta
    pg.evaluate("abrirPdv(); pdv.caixa = tabela('caixas').salvar({data:new Date().toISOString(), caixa:caixaNumero(), operador:'X', abertura:0, aberto:true}); void editarContaSalao('mesa','5')")
    pg.wait_for_selector('#slTot')
    t = pg.inner_text('#slTot')
    ok('serviço 10%' in t and '10,39' in t and '114,29' in t, 'tela da mesa mostra consumo, serviço e total')
    if SAIDA: pg.screenshot(path=SAIDA + '/taxa-conta.png')
    pg.click('#slTx'); pg.wait_for_timeout(200)
    ok(pg.evaluate("contaSalao('mesa','5').total") == 10390 and 'COBRAR TAXA' in pg.inner_text('#slTx'), 'tirar a taxa (motivo + permissão)')
    ok(pg.evaluate("tabela('auditoria').todos().some(a => a.acao === 'Taxa de serviço retirada' && a.detalhe.includes('Cliente pediu') && a.autorizadoPor === 'Gerente')"), 'retirada fica na auditoria com motivo e quem autorizou')
    pg.click('#slTx'); pg.wait_for_timeout(200)
    ok(pg.evaluate("contaSalao('mesa','5').total") == 11429, 'voltar a cobrar a taxa')
    # Fechar no caixa: a venda leva a taxa
    pg.evaluate("document.querySelector('.pdv-dlg[open] [data-x]').click()")
    pg.evaluate("fecharContaNoCaixa(contaSalao('mesa','5'))"); pg.wait_for_timeout(400)
    ok(pg.evaluate("totalPdv()") == 11429 and 'TAXA DE SERVIÇO 10%' in pg.inner_text('#pdvExtra').upper(), 'conta carregada no caixa com a taxa no total')
    pg.evaluate("pdv.venda.descTotal = 390; desenharPdv()")
    ok(pg.evaluate("taxaServicoPdv()") == 1000 and pg.evaluate("totalPdv()") == 11000, 'desconto na venda: taxa recalculada sobre o consumo com desconto')
    pg.evaluate("pdv.venda.descTotal = 0; desenharPdv()")
    if SAIDA: pg.screenshot(path=SAIDA + '/taxa-pdv.png')
    v = pg.evaluate("""()=>{ const f = formasAtivas().find(x => /dinheiro/i.test(x.tipo)) || formasAtivas()[0];
      const venda = gravarVendaPdv({lanc:[{forma:f, recebido:totalPdv(), parcelas:1}], troco:0}, false); return venda; }""")
    ok(v['total'] == 11429 and v['taxaServico'] == {'pct':10, 'valor':1039}, 'venda gravada com total e taxa de serviço')
    ok(pg.evaluate("contaSalao('mesa','5')") is None, 'mesa fechada (paga)')
    cup = pg.evaluate(f"cupomVenda(tabela('vendas').porId('{v['id']}'))")
    ok('Taxa de serviço (10%)' in cup and '114,29' in cup, 'cupom mostra a taxa de serviço')
    itens = pg.evaluate(f"itensDaVenda(tabela('vendas').porId('{v['id']}'))")
    ok(sum(i['outros'] for i in itens) == 1039 and sum(round(i['qtd'] * i['preco']) - i['desconto'] + i['outros'] for i in itens) == 11429, 'NFC-e: taxa rateada em "outras despesas" e soma igual ao total')
    # PDV: tirar a taxa no caixa
    pg.evaluate("fecharContaNoCaixa((()=>{ const c = garantirContaSalao('comanda','9'); lancarItemSalao(c, porIdProduto('P2'), 1, '', 'Bia'); return contaSalao('comanda','9'); })())"); pg.wait_for_timeout(300)
    ok(pg.evaluate("taxaServicoPdv()") == 70, 'comanda também cobra a taxa')
    pg.evaluate("taxaServicoPdv_()"); pg.wait_for_timeout(200)
    ok(pg.evaluate("taxaServicoPdv()") == 0 and pg.evaluate("totalPdv()") == 700, 'F12 › Taxa de serviço tira a taxa da venda (com permissão)')
    pg.evaluate("taxaServicoPdv_()"); pg.wait_for_timeout(200)
    ok(pg.evaluate("taxaServicoPdv()") == 70, 'e inclui de novo')
    # Conta aberta pelo QR Code do 2Kclick com a loja sem taxa no autoatendimento
    pg.evaluate("""()=>{ tabela('contas').salvar({id:'mesa-7-kc', tipo:'mesa', numero:'7', nome:'Carla', status:'aberta', abertaEm:new Date().toISOString(), origem:'autoatendimento', autoatendimento:true, semTaxaServico:true, parciais:[]});
      tabela('contaItens').salvar({id:'mesa-7-kc-1', contaId:'mesa-7-kc', produtoId:'P2', codigo:'2', descricao:'REFRIGERANTE LATA', qtd:1, preco:700, em:new Date().toISOString(), cancelado:false, origem:'2kclick'}); }""")
    ok(pg.evaluate("contaSalao('mesa','7').total") == 700, 'conta aberta pelo QR sem taxa no 2Kclick: não cobra')
    b.close()
print('\nERROS:', erros if erros else 'nenhum')
