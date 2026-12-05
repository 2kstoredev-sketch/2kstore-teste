"""Mesa/comanda: motivo na transferência e na junção (obrigatório ou não), motivo e histórico embaixo do produto no
destino, comprovantes opcionais (transferência, junção, cancelamento), auditoria (avisos ao dono) e a tela da retaguarda.
python3 testes/t_mesa_transf.py"""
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
    pg.evaluate("""() => { armazem.gravar('2kstore.cfg.implantacao', {...(armazem.ler('2kstore.cfg.implantacao') || {}), modulos:{...((armazem.ler('2kstore.cfg.implantacao') || {}).modulos || {}), mesa:true, comanda:true}});
      tabela('produtos').salvar({id:'B1', codigo:'30', descricao:'CERVEJA 600ML', precoVarejo:1200, ativo:true, estoque:100, flags:{}});
      tabela('produtos').salvar({id:'B2', codigo:'31', descricao:'PORCAO DE FRITAS', precoVarejo:3500, ativo:true, estoque:100, flags:{}});
      armazem.gravar(CFG_SALAO, {mesa:{justificar:true, imprimirTransf:true, justificarJuntar:true, imprimirJuntar:true, imprimirCanc:true}});
      window.__lib = []; window.liberar = async (g, i) => { __lib.push(i); return 'DONO'; };
      window.__cp = []; window.imprimirComprovantePdv = async (html, t) => { __cp.push({html, t}); };
      const m3 = garantirContaSalao('mesa', '3'); lancarItemSalao(m3, porIdProduto('B1'), 4, '', 'GARCOM JOAO'); lancarItemSalao(m3, porIdProduto('B2'), 1, 'sem sal', 'GARCOM JOAO');
      garantirContaSalao('mesa', '5'); lancarItemSalao(contaSalao('mesa', '5'), porIdProduto('B1'), 2, '', 'GARCOM ANA'); }""")
    pg.evaluate("abrirPdv()"); pg.wait_for_timeout(400)
    def dlg(): return pg.inner_text('dialog.pdv-dlg[open]') if pg.query_selector('dialog.pdv-dlg[open]') else ''
    def okdlg(): pg.locator('dialog.pdv-dlg[open]').last.locator('.rodape button[type=submit], .rodape button:not([data-x]):not([hidden])').last.click(); pg.wait_for_timeout(400)
    # ---- transferência ----
    pg.evaluate("window.__it = itensDaContaSalao(contaSalao('mesa', '3').ids).find(i => i.produtoId === 'B1'); void transferirItemSalao('mesa', '3', __it)"); pg.wait_for_timeout(400)
    pg.fill('dialog.pdv-dlg[open] [name=n]', '99'); okdlg()
    ok('justificativa' in pg.inner_text('dialog.pdv-dlg[open] .erro').lower() or 'motivo' in pg.inner_text('dialog.pdv-dlg[open] .erro').lower(), 'motivo obrigatório na transferência')
    pg.fill('dialog.pdv-dlg[open] [name=j]', 'Cerveja quente, cliente devolveu'); okdlg(); pg.wait_for_timeout(300)
    d = pg.evaluate("itensDaContaSalao(contaSalao('mesa', '99').ids)[0]")
    ok(d and d['historico'][0]['motivo'] == 'Cerveja quente, cliente devolveu' and d['historico'][0]['de'] == 'mesa 3' and d['historico'][0]['autorizou'] == 'DONO', 'o item na mesa de cancelamento leva o motivo, de onde veio e quem autorizou')
    cp = pg.evaluate("__cp.slice(-1)[0]"); ok(cp and 'TRANSFERÊNCIA DE ITEM' in cp['html'] and 'Cerveja quente' in cp['html'] and 'mesa 3 → mesa 99' in cp['html'], 'comprovante da transferência com o motivo')
    # ---- tela da mesa mostra o motivo embaixo do produto ----
    pg.evaluate("void editarContaSalao('mesa', '99')"); pg.wait_for_timeout(600)
    t = pg.inner_text('#slIt'); ok('Transferido de mesa 3' in t and 'motivo: Cerveja quente' in t, 'na conta, o motivo aparece embaixo do produto')
    pg.screenshot(path='/tmp/mesa-historico.png')
    # ---- cancelamento pelo dono, com histórico no comprovante ----
    pg.evaluate("document.querySelector('#slIt [data-c]').click()"); pg.wait_for_timeout(400); okdlg()
    if pg.query_selector('dialog.pdv-dlg[open] [name=m]'): pg.locator('dialog.pdv-dlg[open] [name=m]').last.fill('Devolvida pelo cliente'); okdlg()
    pg.wait_for_timeout(400)
    cp = pg.evaluate("__cp.slice(-1)[0]"); ok(cp and 'CANCELAMENTO DE ITEM' in cp['html'] and 'Transferido de mesa 3' in cp['html'] and 'Cerveja quente' in cp['html'], 'comprovante do cancelamento traz o histórico e o motivo da transferência')
    for dd in pg.query_selector_all('dialog[open]'): pg.evaluate("d => { d.close(); d.remove(); }", dd)
    # ---- junção ----
    pg.evaluate("void juntarContaSalao(contaSalao('mesa', '5'))"); pg.wait_for_timeout(400); pg.fill('dialog.pdv-dlg[open] [name=n]', '3'); okdlg()
    ok('motivo' in pg.inner_text('dialog.pdv-dlg[open] .erro').lower(), 'motivo obrigatório ao juntar')
    pg.fill('dialog.pdv-dlg[open] [name=j]', 'Grupo juntou as mesas'); okdlg(); pg.wait_for_timeout(300)
    j = [i for i in pg.evaluate("itensDaContaSalao(contaSalao('mesa', '3').ids)") if i.get('historico')]
    ok(j and j[0]['historico'][-1]['tipo'] == 'juntar' and j[0]['historico'][-1]['motivo'] == 'Grupo juntou as mesas', 'itens juntados levam o motivo da junção')
    ok('JUNÇÃO DE CONTAS' in pg.evaluate("__cp.slice(-1)[0].html"), 'comprovante da junção')
    a = pg.evaluate("tabela('auditoria').todos().map(x => x.acao || x.titulo || '')"); ok(any('transferido' in x.lower() for x in a) and any('juntadas' in x.lower() for x in a) and any('cancelado' in x.lower() for x in a), 'transferência, junção e cancelamento na auditoria (avisos ao dono)')
    # ---- retaguarda ----
    pg.evaluate("location.hash = '#vendas/transferencias-mesa'"); pg.wait_for_timeout(800); t = pg.inner_text('body')
    ok('Cerveja quente' in t and 'Grupo juntou as mesas' in t and 'Devolvida pelo cliente' in t and 'Cancelamento' in t, 'retaguarda: histórico com motivos de transferência, junção e cancelamento')
    pg.screenshot(path='/tmp/mesa-relatorio.png', full_page=True)
    print('erros', erros); b.close()
sys.exit(1 if falhas or erros else 0)
