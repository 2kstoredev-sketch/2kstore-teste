"""PDV: tela de bloqueio (manual, automática, senha do operador, gerente), sangria (mostrar ou não o saldo, motivo,
comprovante), limite de sangria (avisar / bloquear), retorno de troco, fundo de caixa (obrigatório ou não, soma ou não)
e relatório de sangrias na retaguarda. python3 testes/t_pdv_seguranca.py"""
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
    pg.evaluate("""async () => { tabela('usuarios').salvar({id:'u-0', ...(await montarSenha('1234'))});
      armazem.gravar('2kstore.cfg.loja', {...cfgLer('loja'), razao:'MERCADINHO BOM PRECO LTDA', fantasia:'Mercadinho Bom Preço', cnpj:'11222333000181'});
      armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), bloqueioMsg:'Promoção de hoje: café 500 g R$ 14,90\\nAceitamos Pix', imp_cupom:'nao'});
      tabela('produtos').salvar({id:'P1', codigo:'10', descricao:'CAFE 500G', precoVarejo:50000, ativo:true, estoque:100, flags:{}});
      window.__lib = []; window.liberar = async (g, i) => { __lib.push(i); return 'GERENTE'; };
      window.__cp = []; window.imprimirComprovantePdv = async (html, t, vias) => { __cp.push({html, t, vias}); }; }""")
    pg.evaluate("abrirPdv()"); pg.wait_for_timeout(500)
    def dlg(): return pg.inner_text('dialog.pdv-dlg[open]') if pg.query_selector('dialog.pdv-dlg[open]') else ''
    def okdlg(): pg.click('dialog.pdv-dlg[open] .rodape button:not([data-x])'); pg.wait_for_timeout(400)
    def fechar():
        for dd in pg.query_selector_all('dialog.pdv-dlg[open]'): pg.evaluate("d => { d.close(); d.remove(); }", dd)
    # ---- fundo de caixa ----
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), fundoObrigatorio:true, fundoSoma:false})")
    pg.evaluate("void abrirCaixaPdv()"); pg.wait_for_timeout(500)
    ok('NÃO soma' in dlg(), 'abertura explica que o fundo não soma no saldo'); pg.screenshot(path='/tmp/seg-abertura.png')
    okdlg(); ok('obrigatório' in pg.inner_text('dialog.pdv-dlg[open] .erro'), 'fundo obrigatório: não abre sem o valor')
    pg.fill('dialog.pdv-dlg[open] [name=v]', '100,00'); okdlg()
    c = pg.evaluate("pdv.caixa"); ok(c['abertura'] == 10000 and c['fundoSoma'] is False and c['operadorId'] == 'u-0', 'caixa aberto com fundo R$ 100,00 que não soma')
    din = lambda: pg.evaluate("formasDoCaixaPdv(pdv.caixa).find(f => f.forma === formaDinheiroPdv()).calculado")
    ok(din() == 0 and pg.evaluate("gavetaPdv()") == 10000, 'saldo do caixa sem o fundo (R$ 0,00); gaveta física R$ 100,00')
    pg.evaluate("tabela('caixas').salvar({id:pdv.caixa.id, fundoSoma:true}); pdv.caixa = tabela('caixas').porId(pdv.caixa.id)")
    ok(din() == 10000, 'fundo que soma entra no saldo (R$ 100,00)')
    # ---- sangria ----
    pg.evaluate("adicionarItemPdv(porIdProduto('P1'), 3)"); pg.wait_for_timeout(200)
    pg.evaluate("void finalizarPdv(false)"); pg.wait_for_timeout(400); pg.evaluate("[...document.querySelectorAll('#pgFormas button')].find(b => /DINHEIRO/.test(b.textContent)).click()"); pg.wait_for_timeout(200); pg.evaluate("document.querySelector('#pgOk').click()"); pg.wait_for_timeout(800)
    fechar()
    pg.evaluate("void sangriaPdv()"); pg.wait_for_timeout(400)
    ok('R$\xa01.600,00' in dlg() or 'R$ 1.600,00' in dlg(), 'sangria mostra o dinheiro no caixa (R$ 1.600,00)', dlg()[:80])
    pg.screenshot(path='/tmp/seg-sangria.png')
    pg.fill('dialog.pdv-dlg[open] [name=v]', '200,00'); okdlg(); ok('motivo' in pg.inner_text('dialog.pdv-dlg[open] .erro'), 'sangria exige o motivo')
    pg.fill('dialog.pdv-dlg[open] [name=m]', 'Compra para a loja'); okdlg(); pg.wait_for_timeout(300)
    m = pg.evaluate("tabela('caixaMov').todos().filter(x => x.tipo === 'sangria').slice(-1)[0]")
    ok(m and m['valor'] == 20000 and m['motivo'] == 'Compra para a loja' and m['autorizadoPor'] == 'GERENTE', 'sangria gravada com motivo e quem autorizou')
    cp = pg.evaluate("__cp.slice(-1)[0]"); ok(cp and 'SANGRIA' in cp['html'] and 'duzentos reais' in cp['html'] and 'Quem recebeu o dinheiro' in cp['html'], 'comprovante da sangria com valor por extenso e assinaturas')
    open('/tmp/seg-sangria.html', 'w').write('<style>' + pg.evaluate("CSS_DOCUMENTOS") + '.cupom{width:72mm}</style>' + cp['html'])
    ok(pg.evaluate("tabela('auditoria').todos().some(a => JSON.stringify(a).includes('Sangria'))"), 'sangria vai para a auditoria (e para os avisos ao dono)')
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), sangriaVerSaldo:false})"); pg.evaluate("void sangriaPdv()"); pg.wait_for_timeout(400)
    ok('1.400' not in dlg() and 'Retirada de dinheiro' in dlg(), 'sem "mostrar o dinheiro": não aparece valor nenhum')
    pg.fill('dialog.pdv-dlg[open] [name=m]', 'x'); pg.fill('dialog.pdv-dlg[open] [name=v]', '99999'); okdlg()
    ok('maior que o dinheiro' in pg.inner_text('dialog.pdv-dlg[open] .erro') and '1.400' not in pg.inner_text('dialog.pdv-dlg[open] .erro'), 'valor acima do caixa: recusa sem revelar o saldo'); fechar()
    # ---- retorno de troco ----
    pg.evaluate("void retornoTrocoPdv()"); pg.wait_for_timeout(400); pg.fill('dialog.pdv-dlg[open] [name=v]', '250,00'); okdlg()
    ok('passa do valor da sangria' in pg.inner_text('dialog.pdv-dlg[open] .erro'), 'retorno não passa do valor da sangria')
    pg.fill('dialog.pdv-dlg[open] [name=v]', '37,50'); pg.fill('dialog.pdv-dlg[open] [name=m]', 'troco do mercado'); okdlg(); pg.wait_for_timeout(300)
    r = pg.evaluate("tabela('caixaMov').todos().filter(x => x.subtipo === 'retorno').slice(-1)[0]")
    ok(r and r['valor'] == 3750 and r['retornoDe'] == m['id'] and r['tipo'] == 'reforco', 'retorno de troco entra no caixa ligado à sangria')
    ok(pg.evaluate("gavetaPdv()") == 10000 + 150000 - 20000 + 3750, 'gaveta: 100 + 1.500 − 200 + 37,50 = R$ 1.437,50')
    # ---- limite de sangria ----
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), sangriaVerSaldo:true, sangriaLimite:1000, sangriaAcao:'avisar'}); tabela('caixas').salvar({id:pdv.caixa.id, avisoSangria:0}); pdv.caixa = tabela('caixas').porId(pdv.caixa.id)")
    pg.evaluate("void avisoLimiteSangriaPdv()"); pg.wait_for_timeout(400)
    ok('Hora da sangria' in dlg(), 'limite de R$ 1.000 atingido: avisa'); pg.screenshot(path='/tmp/seg-aviso-sangria.png'); fechar()
    ok(pg.evaluate("tabela('auditoria').todos().some(a => JSON.stringify(a).includes('Limite de sangria'))"), 'aviso do limite vai ao dono (auditoria de gravidade alta)')
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), sangriaAcao:'bloquear'})")
    r = pg.evaluate("adicionarItemPdv(porIdProduto('P1'), 1).then(() => 'ok', e => e.message)")
    ok('Faça a sangria' in r, 'bloquear: não começa venda nova acima do limite', r)
    pg.evaluate("void sangriaPdv()"); pg.wait_for_timeout(400); pg.click('#sgTudo'); pg.fill('dialog.pdv-dlg[open] [name=m]', 'Guardar no cofre'); okdlg(); pg.wait_for_timeout(300)
    r = pg.evaluate("adicionarItemPdv(porIdProduto('P1'), 1).then(() => 'ok', e => e.message)"); ok(r == 'ok', 'depois da sangria, volta a vender', r)
    pg.evaluate("pdv.venda = novaVendaPdv(); desenharPdv()")
    # ---- tela de bloqueio ----
    pg.evaluate("bloquearPdv()"); pg.wait_for_timeout(500)
    t = pg.inner_text('#pdvBloqueio'); ok('BLOQUEADO' in t and 'ENTER' in t and ('Promoção de hoje' in t or 'Aceitamos Pix' in t), 'tela de bloqueio com aviso, mensagens e como desbloquear')
    pg.screenshot(path='/tmp/seg-bloqueio.png')
    pg.keyboard.press('F2'); pg.wait_for_timeout(300); ok(dlg() == '', 'bloqueado: as teclas do PDV não funcionam')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(200); pg.fill('#bqSenha', '0000'); pg.press('#bqSenha', 'Enter'); pg.wait_for_timeout(500)
    ok(pg.inner_text('#bqErro') == 'Senha incorreta.' and pg.evaluate("pdv.bloqueado"), 'senha errada não desbloqueia'); pg.screenshot(path='/tmp/seg-bloqueio-senha.png')
    pg.fill('#bqSenha', '1234'); pg.press('#bqSenha', 'Enter'); pg.wait_for_timeout(500)
    ok(not pg.evaluate("pdv.bloqueado") and not pg.query_selector('#pdvBloqueio'), 'senha do operador desbloqueia')
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), bloqueioMin:1}); ultimaAtividadePdv = Date.now() - 61000"); pg.wait_for_timeout(11000)
    ok(pg.evaluate("pdv.bloqueado") and 'sem uso' in pg.inner_text('#pdvBloqueio'), 'bloqueia sozinho depois de 1 minuto parado')
    pg.click('#pdvBloqueio'); pg.wait_for_timeout(200); pg.click('#bqGer'); pg.wait_for_timeout(500)
    ok(not pg.evaluate("pdv.bloqueado") and 'Desbloquear o caixa' in pg.evaluate("__lib"), 'o gerente também desbloqueia')
    # ---- retaguarda ----
    pg.evaluate("fecharPdv && fecharPdv()") if pg.evaluate("typeof fecharPdv === 'function'") else None
    pg.evaluate("location.hash = '#vendas/sangrias'"); pg.wait_for_timeout(800); t = pg.inner_text('body')
    ok('Sangria líquida' in t and 'Compra para a loja' in t and 'Retorno de troco' in t and 'Guardar no cofre' in t, 'retaguarda: relatório de sangrias com totais, motivos e retornos')
    pg.screenshot(path='/tmp/seg-relatorio.png', full_page=True)
    print('erros', erros); b.close()
sys.exit(1 if falhas or erros else 0)
