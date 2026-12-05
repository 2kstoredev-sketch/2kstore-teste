"""PDV: tara na pesagem (cadastrada, automática, tecla T, na tela e no cupom), fidelidade (cashback, pontos, N compras),
vale-troca (estoque volta, comprovante, usado como pagamento com saldo), devolução pela forma escolhida, comprovante
de venda a prazo com saldo anterior, telas Fidelidade e Trocas e devoluções, selo do Serviço 2K fora dos botões.
python3 testes/t_pdv_fidelidade.py"""
import os, sys
from playwright.sync_api import sync_playwright
RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
falhas = []; erros = []
def ok(c, t, x=''):
    print(('OK   ' if c else 'FALHA'), t, x, flush=True)
    if not c: falhas.append(t)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1280, 'height': 900})
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.goto('file://' + RAIZ + '/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("localStorage.clear(); armazem._mem.clear(); indexedDB.deleteDatabase('2kstore-dados')"); pg.wait_for_timeout(300)
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1200)
    pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()"); pg.wait_for_timeout(300)
    pg.evaluate("""() => { const kg = tabela('unidades').todos().find(u => u.fracionavel), un = tabela('unidades').todos().find(u => !u.fracionavel);
      armazem.gravar('2kstore.cfg.loja', {...cfgLer('loja'), razao:'ACAI DO NORTE LTDA', fantasia:'Açaí do Norte', cnpj:'11222333000181', telefone:'85999990000'});
      tabela('produtos').salvar({id:'A1', codigo:'50', descricao:'ACAI NO PESO', precoVarejo:4990, ativo:true, estoque:100, unidadeId:kg.id, flags:{balanca:true}});
      tabela('produtos').salvar({id:'C1', codigo:'60', descricao:'CAMISA POLO M', precoVarejo:8990, ativo:true, estoque:10, unidadeId:un.id, flags:{}});
      tabela('produtos').salvar({id:'C2', codigo:'61', descricao:'CAMISA POLO G', precoVarejo:8990, ativo:true, estoque:10, unidadeId:un.id, flags:{}});
      tabela('taras').salvar({id:'T1', codigo:'1', nome:'Tigela 300 ml', pesoG:25, ativo:true});
      tabela('taras').salvar({id:'T2', codigo:'2', nome:'Tigela 500 ml', pesoG:45, ativo:true, automatica:true});
      tabela('pessoas').salvar({id:'CL1', codigo:'1', nome:'MARIA SOUZA', documento:'52998224725', cliente:true, ativo:true});
      if (!tabela('formasPagamento').todos().some(f => f.geraReceber)) tabela('formasPagamento').salvar({descricao:'FIADO', tipo:'Crediário', ativo:true, geraReceber:true, troco:false});
      tabela('caixas').salvar({id:'cx', data:new Date().toISOString(), caixa:'1', operador:'t', abertura:0, aberto:true});
      armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), usarTara:true, imp_cupom:'nao'});
      window.__lib = []; window.liberar = async (g, i) => { __lib.push(i); return 'gerente'; }; window.lerPesoBalanca = async () => 0.545;
      window.__cp = []; window.imprimirComprovantePdv = async (html, t, vias) => { __cp.push({html, t, vias}); }; }""")
    pg.evaluate("abrirPdv()"); pg.wait_for_timeout(600); pg.evaluate("pdv.caixa = tabela('caixas').porId('cx')")
    def digitar(t):
        pg.fill('#pdvCodigo', t); pg.press('#pdvCodigo', 'Enter'); pg.wait_for_timeout(450)
    def dlg():
        return pg.inner_text('dialog.pdv-dlg[open]') if pg.query_selector('dialog.pdv-dlg[open]') else ''
    def okdlg():
        pg.click('dialog.pdv-dlg[open] .rodape button:not([data-x])'); pg.wait_for_timeout(400)
    def pagar(forma='DINHEIRO'):
        pg.evaluate("void finalizarPdv(false)"); pg.wait_for_timeout(500)
        pg.evaluate(f"[...document.querySelectorAll('#pgFormas button')].find(b => /{forma}/.test(b.textContent)).click()"); pg.wait_for_timeout(300)
        pg.evaluate("document.querySelector('#pgOk').click()"); pg.wait_for_timeout(900)
    # ---- tara ----
    digitar('50'); pg.click('#pesoLer'); pg.wait_for_timeout(200)
    ok(pg.evaluate("document.querySelector('dialog.pdv-dlg[open] [name=tara]').value") == 'T2', 'pesagem: tara automática já vem marcada (Tigela 500 ml)')
    pg.screenshot(path='/tmp/fid-tara-pesagem.png'); okdlg()
    it = pg.evaluate("ativosPdv().slice(-1)[0]")
    ok(it['qtd'] == 0.5 and it['tara']['kg'] == 0.045 and it['tara']['valor'] == 225, 'tara desconta 45 g do peso (0,545 → 0,500 kg) e R$ 2,25 do valor', it.get('tara'))
    tela = pg.inner_text('#pdvLista'); ok('Tara Tigela 500 ml' in tela and 'bruto 0,545 kg' in tela, 'a tela do PDV mostra a tara, o peso e o valor descontados')
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), btn_T:true})"); pg.focus('#pdvCodigo'); pg.keyboard.press('t'); pg.wait_for_timeout(400); pg.select_option('dialog.pdv-dlg[open] [name=tara]', 'T1'); okdlg()
    it = pg.evaluate("ativosPdv().slice(-1)[0]"); ok(it['qtd'] == 0.52 and it['tara']['nome'] == 'Tigela 300 ml', 'tecla T troca a tara do item (0,545 − 0,025 = 0,520 kg)')
    pg.screenshot(path='/tmp/fid-tara-tela.png')
    html = pg.evaluate("cupomVenda({numero:1, data:new Date().toISOString(), itens:ativosPdv(), total:totalPdv(), pagamentos:[]})")
    ok('Tara Tigela 300 ml' in html and '0,025 kg' in html, 'o cupom do cliente mostra a tara')
    pg.evaluate("pdv.venda = novaVendaPdv(); desenharPdv()")
    # ---- fidelidade: cashback ----
    pg.evaluate("armazem.gravar('2kstore.cfg.fidelidade', {ativo:true, modo:'cashback', cashbackPct:5, validadeDias:180}); armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), btn_C:true, btn_T:true})"); pg.evaluate("desenharBotoesPdv()")
    ok('C' in pg.evaluate("[...document.querySelectorAll('#pdvBotoes [data-k]')].map(b => b.dataset.k)"), 'botão C Fidelidade aparece quando marcado')
    digitar('60'); pg.evaluate("pdv.venda.cliente = {doc:'52998224725', nome:'MARIA SOUZA'}"); pagar()
    v = pg.evaluate("tabela('vendas').todos().slice(-1)[0]")
    ok(v.get('fidelidade', {}).get('ganho') == 'R$\xa04,50 de cashback' or '4,50' in v.get('fidelidade', {}).get('ganho', ''), 'compra de R$ 89,90 gera R$ 4,50 de cashback', v.get('fidelidade'))
    ok('FIDELIDADE' in pg.evaluate("cupomVenda(tabela('vendas').todos().slice(-1)[0])") , 'o cupom mostra o ganho e o saldo')
    digitar('61'); pg.evaluate("pdv.venda.cliente = {doc:'52998224725', nome:'MARIA SOUZA'}"); pg.focus('#pdvCodigo'); pg.keyboard.press('c'); pg.wait_for_timeout(400)
    ok('4,50' in dlg(), 'tecla C mostra o saldo do cliente'); pg.screenshot(path='/tmp/fid-usar.png'); okdlg()
    ok(pg.evaluate("pdv.venda.parciais.slice(-1)[0].valor") == 450, 'cashback abatido da venda')
    pagar()
    s = pg.evaluate("saldoFid('CL1')"); ok(s['valor'] == round(8540 * 0.05), 'usou R$ 4,50 e ganhou 5% só sobre o que pagou (R$ 85,40 → R$ 4,27)', s)
    # ---- fidelidade: N compras ----
    pg.evaluate("armazem.gravar('2kstore.cfg.fidelidade', {ativo:true, modo:'compras', comprasN:2, compraMin:5000, premio:1000})"); pg.evaluate("tabela('fidelidadeMov').substituir([])")
    for _ in range(2):
        digitar('60'); pg.evaluate("pdv.venda.cliente = {doc:'52998224725', nome:'MARIA SOUZA'}"); pagar()
    s = pg.evaluate("saldoFid('CL1')"); ok(s['valor'] == 1000 and s['compras'] == 0, 'na 2ª compra de R$ 50+ ganha R$ 10,00 e o cartão zera', s)
    # ---- vale-troca ----
    est0 = pg.evaluate("porIdProduto('C1').estoque")
    pg.evaluate("void trocaDevolucaoPdv()"); pg.wait_for_timeout(500)
    pg.fill('dialog.pdv-dlg[open] [name=cliente]', 'MARIA SOUZA'); pg.fill('#tdCod', '60'); pg.press('#tdCod', 'Enter'); pg.wait_for_timeout(200); pg.press('#tdQt', 'Enter'); pg.wait_for_timeout(200)
    pg.fill('dialog.pdv-dlg[open] [name=motivo]', 'Tamanho errado'); pg.screenshot(path='/tmp/fid-troca.png'); okdlg(); pg.wait_for_timeout(300)
    t = pg.evaluate("tabela('trocas').todos().slice(-1)[0]"); vt = pg.evaluate("tabela('valesTroca').todos().slice(-1)[0]")
    ok(t and t['tipo'] == 'vale' and t['total'] == 8990 and vt['valor'] == 8990, 'vale-troca de R$ 89,90 gerado')
    ok(pg.evaluate("porIdProduto('C1').estoque") == est0 + 1, 'o produto trocado voltou ao estoque')
    ok(pg.evaluate("tabela('auditoria').todos().some(a => /Vale-troca emitido/.test(a.acao || a.titulo || JSON.stringify(a)))"), 'fica na auditoria com quem autorizou')
    cp = pg.evaluate("__cp.slice(-1)[0]"); ok(cp and 'VALE-TROCA Nº' in cp['html'] and 'CAMISA POLO M' in cp['html'] and 'Tamanho errado' in cp['html'] and 'K' in cp['html'], 'comprovante do vale-troca com itens, motivo e rodapé')
    open('/tmp/fid-vale.html', 'w').write('<style>' + pg.evaluate("CSS_DOCUMENTOS") + '.cupom{width:72mm}</style>' + cp['html'])
    est2 = pg.evaluate("porIdProduto('C2').estoque")
    digitar('61'); digitar('60'); pg.evaluate("void usarValeTrocaPdv()"); pg.wait_for_timeout(400); pg.fill('dialog.pdv-dlg[open] [name=c]', str(vt['codigo'])); okdlg()
    ok(pg.evaluate("pdv.venda.parciais.slice(-1)[0].valor") == 8990, 'vale-troca abatido na venda nova (F12 › 60)')
    pagar()
    vt2 = pg.evaluate("tabela('valesTroca').porId(%r)" % vt['id']); vn = pg.evaluate("tabela('vendas').todos().slice(-1)[0]")
    ok(vt2['usado'] and vt2['usos'][0]['vendaNumero'] == vn['numero'], 'vale fica marcado como usado, com a venda')
    ok(pg.evaluate("porIdProduto('C2').estoque") == est2 - 1, 'o que foi levado saiu do estoque')
    ok(any(x['forma'] == 'VALE TROCA' for x in vn['pagamentos']) and vn['total'] == 17980, 'venda com R$ 89,90 em vale e o resto pago')
    pg.evaluate("void usarValeTrocaPdv()"); pg.wait_for_timeout(300); pg.fill('dialog.pdv-dlg[open] [name=c]', str(vt['codigo'])); okdlg()
    ok('já foi usado' in pg.inner_text('dialog.pdv-dlg[open] .erro'), 'vale usado não passa de novo')
    for dd in pg.query_selector_all('dialog.pdv-dlg[open]'): pg.evaluate("d => { d.close(); d.remove(); }", dd)
    # ---- devolução pelo PIX ----
    pg.evaluate("void trocaDevolucaoPdv()"); pg.wait_for_timeout(500)
    pg.check('dialog.pdv-dlg[open] [name=tipo][value=devolucao]'); pg.fill('#tdCod', '61'); pg.press('#tdCod', 'Enter'); pg.wait_for_timeout(200); pg.press('#tdQt', 'Enter')
    opts = pg.evaluate("[...document.querySelectorAll('dialog.pdv-dlg[open] [name=forma] option')].map(o => o.value)"); forma = next((o for o in opts if 'PIX' in o), opts[0])
    pg.select_option('dialog.pdv-dlg[open] [name=forma]', forma); pg.fill('dialog.pdv-dlg[open] [name=motivo]', 'Defeito na costura'); okdlg(); pg.wait_for_timeout(300)
    m = pg.evaluate("tabela('caixaMov').todos().filter(x => x.tipo === 'devolucao').slice(-1)[0]")
    ok(m and m['forma'] == forma and m['valor'] == 8990 and 'Defeito' in m['motivo'], f'devolução sai do caixa na forma escolhida ({forma})')
    cp = pg.evaluate("__cp.slice(-1)[0]"); ok(cp['vias'] == 2 and 'DEVOLUÇÃO Nº' in cp['html'] and 'Assinatura do cliente' in cp['html'], 'devolução: comprovante em 2 vias para o cliente assinar')
    # ---- fiado: comprovante com saldo anterior ----
    fiado = pg.evaluate("tabela('formasPagamento').todos().find(f => f.geraReceber).descricao")
    pg.evaluate("tabela('contasReceber').salvar({cliente:'MARIA SOUZA', clienteId:'CL1', valor:15000, pago:5000, vencimento:'2026-11-10', parcela:1, vendaId:'antiga'})")
    digitar('60'); pg.evaluate("pdv.venda.cliente = {doc:'52998224725', nome:'MARIA SOUZA'}"); pagar(fiado.split()[0])
    cp = pg.evaluate("__cp.slice(-1)[0]") or {}; h = cp.get('html', '').replace('\xa0', ' ')
    ok('VENDA A PRAZO' in h and 'Saldo anterior em aberto' in h and 'R$ 100,00' in h and 'R$ 189,90' in h and 'Reconheço que devo' in h and cp.get('vias') == 2, 'fiado: comprovante com saldo anterior R$ 100,00, total devido R$ 189,90, confissão e 2 vias')
    if h: open('/tmp/fid-fiado.html', 'w').write('<style>' + pg.evaluate("CSS_DOCUMENTOS") + '.cupom{width:72mm}</style>' + cp['html'])
    # ---- retaguarda ----
    pg.evaluate("fecharPdv && fecharPdv()") if pg.evaluate("typeof fecharPdv === 'function'") else None
    pg.evaluate("location.hash = '#vendas/devolucoes'"); pg.wait_for_timeout(700); t = pg.inner_text('body')
    ok('Trocas e devoluções' in t and 'Tamanho errado' in t and 'Defeito na costura' in t and 'Vales-troca' in t, 'retaguarda: histórico de trocas, devoluções e vales')
    pg.screenshot(path='/tmp/fid-tela-trocas.png', full_page=True)
    pg.evaluate("location.hash = '#vendas/fidelidade'"); pg.wait_for_timeout(700); t = pg.inner_text('body')
    ok('Fidelidade ligada' in t and 'MARIA SOUZA' in t, 'retaguarda: tela de fidelidade com os clientes')
    pg.screenshot(path='/tmp/fid-tela-fidelidade.png', full_page=True)
    print('erros', erros); b.close()
sys.exit(1 if falhas or erros else 0)
