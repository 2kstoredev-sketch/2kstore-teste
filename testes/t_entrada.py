"""Entrada de nota (XML/radar): vínculo manual de produto não reconhecido, fracionado (caixa × unidades, pacote → maços),
valor unitário editado, frete/IPI no custo, markup/margem com arredondamento, atacado, cadastro de novos com foto/marca pelo
código de barras (busca simulada) e vínculo lembrado na nota seguinte do mesmo fornecedor. Não precisa de serviço externo."""
import sys
from playwright.sync_api import sync_playwright
RAIZ = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/2kstore'
erros = []
def ok(c, t):
    print(('OK   ' if c else 'FALHA'), t)
    if not c: erros.append(t)
def item(n, cod, ean, nome, un, q, vun, extra=''):
    return f"""<det nItem="{n}"><prod><cProd>{cod}</cProd><cEAN>{ean}</cEAN><xProd>{nome}</xProd><NCM>22021000</NCM><CFOP>5102</CFOP><uCom>{un}</uCom><qCom>{q}</qCom><vUnCom>{vun}</vUnCom><vProd>{q*vun:.2f}</vProd>{extra}</prod><imposto><ICMS><ICMSSN102><orig>0</orig><CSOSN>102</CSOSN></ICMSSN102></ICMS></imposto></det>"""
def nfe(num, itens, total):
    ch = f'2326111234567800019055001{num:09d}1000000011'[:44].ljust(44, '0')
    return f"""<?xml version="1.0"?><nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe{ch}"><ide><nNF>{num}</nNF><serie>1</serie><dhEmi>2026-11-28T10:00:00-03:00</dhEmi></ide>
<emit><CNPJ>12345678000190</CNPJ><xNome>DISTRIBUIDORA BOM PRECO LTDA</xNome></emit>{itens}<total><ICMSTot><vNF>{total:.2f}</vNF></ICMSTot></total>
<cobr><dup><nDup>001</nDup><dVenc>2026-12-28</dVenc><vDup>{total:.2f}</vDup></dup></cobr></infNFe></NFe></nfeProc>"""
X1 = nfe(501, item(1, 'CC2L', 'SEM GTIN', 'REFRIG COCA COLA PET 2L CX C/12', 'CX', 5, 60.0) + item(2, 'CIG01', 'SEM GTIN', 'CIGARRO FILTRO VERMELHO PCT', 'PCT', 1, 100.0)
         + item(3, 'TO77', '7891000100103', 'TOALHA BANHO FELPUDA', 'UN', 2, 22.0, '<vFrete>10.00</vFrete>'), 300 + 100 + 44 + 10)
X2 = nfe(502, item(1, 'CC2L', 'SEM GTIN', 'REFRIG COCA COLA PET 2L CX C/12', 'CX', 2, 61.2), 122.4)
PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width':1280, 'height':900})
    pg.on('pageerror', lambda e: erros.append('pageerror: ' + str(e)))
    pg.goto(f'file://{RAIZ}/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1500); pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()"); pg.wait_for_timeout(300)
    pg.evaluate("""() => { tabProdutos.salvar({...produtoPadrao(), id:'COCA', codigo:'500', descricao:'COCA-COLA PET 2 LITROS', unidadeId:'u-un', precoVarejo:800, custo:450, estoque:0});
      window.svcChamar = async c => c.startsWith('/gtin/') ? ({ok:true, gtin:'7891000100103', fonte:'Cosmos', descricao:'TOALHA DE BANHO SANTISTA FELPUDA AZUL', ncm:'63026000', marca:'SANTISTA', imagem:'%s'}) : ({ok:false, erro:'sem serviço'}); }""" % PNG)
    pg.evaluate("(x) => { abrirEntradaXml(); carregarXmlsEntrada([x]); }", X1); pg.wait_for_timeout(300)
    est = pg.evaluate("xmlNotas[0].escolhas.map(c => c.acao + ':' + (c.produtoId || ''))")
    ok(est == ['novo:', 'novo:', 'novo:'], f'nenhum item reconhecido de cara (Coca sem código de barras no cadastro): {est}')
    sel = lambda i, k: f'[data-card="0-{i}"] [data-k="{k}"]'
    # 1) Coca: vincular ao produto que existe, caixa com 12, margem 40% com final ,90 e atacado
    pg.select_option(sel(0, 'acao'), 'vincular'); pg.wait_for_timeout(100)
    pg.fill(sel(0, 'produto'), '500 · COCA-COLA PET 2 LITROS'); pg.dispatch_event(sel(0, 'produto'), 'change'); pg.wait_for_timeout(100)
    pg.fill(sel(0, 'fator'), '12'); pg.dispatch_event(sel(0, 'fator'), 'change'); pg.wait_for_timeout(100)
    ok(pg.inner_text('[data-card="0-0"] [data-saida=qtd]') == '60 UN', '5 caixas × 12 = 60 UN no estoque')
    ok('5,00' in pg.inner_text('[data-card="0-0"] [data-saida=custo]'), 'custo por unidade: R$ 300,00 ÷ 60 = R$ 5,00')
    pg.select_option('#entModo', 'margem'); pg.select_option('#entArred', '90'); pg.wait_for_timeout(100)
    pg.fill(sel(0, 'pct'), '40'); pg.wait_for_timeout(100)
    ok(pg.input_value(sel(0, 'venda')) == '8,90', f'margem 40% sobre custo 5,00 = 8,33 → arredondado 8,90 ({pg.input_value(sel(0, "venda"))})')
    pg.fill(sel(0, 'atacado'), '7,50'); pg.fill(sel(0, 'qtdAtacado'), '12')
    ok(pg.is_checked(sel(0, 'atualizarPreco')), 'mexer no preço marca "atualizar os preços do produto"')
    # 2) Cigarro: pacote vira 10 maços (valor unitário recalculado), 20 cigarros por maço, preço digitado
    pg.fill(sel(1, 'qtd'), '10'); pg.dispatch_event(sel(1, 'qtd'), 'change'); pg.wait_for_timeout(100)
    ok(pg.input_value(sel(1, 'vUn')) == '10,00', f'qtd 1 PCT → 10: o total da nota fica e o unitário vira 10,00 ({pg.input_value(sel(1, "vUn"))})')
    pg.fill(sel(1, 'fator'), '20'); pg.dispatch_event(sel(1, 'fator'), 'change'); pg.wait_for_timeout(100)
    ok(pg.inner_text('[data-card="0-1"] [data-saida=qtd]') == '200 UN', '10 maços × 20 = 200 UN')
    pg.fill(sel(1, 'venda'), '0,75'); pg.wait_for_timeout(50)
    ok(pg.input_value(sel(1, 'pct')) == '33,33', f'preço 0,75 sobre custo 0,50 = margem 33,33% ({pg.input_value(sel(1, "pct"))})')
    # 3) Toalha: busca pelo código de barras (foto e marca), valor unitário corrigido à mão, frete no custo
    pg.click('#entGtinTodos'); pg.wait_for_timeout(400)
    ok(pg.is_visible('[data-card="0-2"] .ent-gtin img'), 'prévia da foto achada pelo código de barras')
    pg.check(sel(2, 'usarDescricao'))
    pg.fill(sel(2, 'vUn'), '25'); pg.dispatch_event(sel(2, 'vUn'), 'change'); pg.wait_for_timeout(100)
    ok('30,00' in pg.inner_text('[data-card="0-2"] [data-saida=custo]'), 'custo com frete: (2 × 25,00 + 10,00) ÷ 2 = 30,00')
    pg.fill(sel(2, 'pct'), '50'); pg.wait_for_timeout(50)
    ok(pg.input_value(sel(2, 'venda')) == '60,90', f'margem 50% sobre 30,00 = 60,00 → 60,90 ({pg.input_value(sel(2, "venda"))})')
    pg.screenshot(path='/tmp/entrada_nota.png', full_page=False)
    pg.click('#xmlOk'); pg.wait_for_timeout(800)
    ok(not pg.is_visible('#dlgXml[open]'), 'nota lançada e a tela fechou: ' + pg.inner_text('#xmlErro'))
    c = pg.evaluate("porIdProduto('COCA')")
    ok(c['estoque'] == 60 and c['custo'] == 500 and c['precoVarejo'] == 890 and c['precoAtacado'] == 750 and c['qtdAtacado'] == 12, f"Coca: 60 un, custo 5,00, venda 8,90, atacado 7,50 a partir de 12 ({c['estoque']}, {c['custo']}, {c['precoVarejo']}, {c['precoAtacado']})")
    ok(any('Preço de varejo: R$' in h['texto'] and '8,90' in h['texto'] for h in c['historico']), 'histórico do produto registra o preço novo')
    cig = pg.evaluate("todosProdutos().find(p => p.referencia === 'CIG01')")
    ok(cig and cig['estoque'] == 200 and cig['custo'] == 50 and cig['precoVarejo'] == 75 and pg.evaluate(f"siglaUn(porIdProduto('{cig['id']}'))") == 'UN', 'cigarro novo: 200 UN a 0,50, venda 0,75')
    to = pg.evaluate("todosProdutos().find(p => p.barras === '7891000100103')")
    ok(to and to['descricao'] == 'TOALHA DE BANHO SANTISTA FELPUDA AZUL' and to['custo'] == 3000 and to['precoVarejo'] == 6090 and to['ncm'] == '22021000', 'toalha nova com a descrição da busca, custo com frete e NCM do XML')
    ok(pg.evaluate(f"rotuloRef('marcas', porIdProduto('{to['id']}').marcaId)") == 'SANTISTA', 'marca cadastrada e ligada ao produto')
    ok(pg.evaluate(f"bancoImagens.porProduto('{to['id']}').then(l => l.length)") == 1, 'foto gravada na galeria do produto')
    ok(pg.evaluate("tabela('contasPagar').todos().length") == 1, 'parcela em contas a pagar')
    # Nota seguinte do mesmo fornecedor: a Coca já vem vinculada e com 12 por caixa
    pg.evaluate("(x) => { abrirEntradaXml(); carregarXmlsEntrada([x]); }", X2); pg.wait_for_timeout(300)
    e2 = pg.evaluate("xmlNotas[0].escolhas[0]")
    ok(e2['acao'] == 'vincular' and e2['produtoId'] == 'COCA' and e2['fator'] == 12, 'segunda nota: vínculo e fracionado lembrados')
    pg.click('#xmlOk'); pg.wait_for_timeout(600)
    c = pg.evaluate("porIdProduto('COCA')")
    ok(c['estoque'] == 84 and c['custo'] == 503 and c['precoVarejo'] == 890, f"Coca: +24 un, custo médio (60×5,00 + 24×5,10)/84 = 5,03 ({c['estoque']}, {c['custo']}) e preço mantido")
    b.close()
print('\nERROS:', erros if erros else 'nenhum')
