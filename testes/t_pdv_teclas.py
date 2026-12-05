"""PDV: código da função com barra (98/ ou /98), letras de atalho (D, R, Q, V), botões visíveis por modo fiscal,
quantidade × código (liga/desliga), quantidade digitada em KG/M e peso de balança (permitir, senha, só balança).
python3 testes/t_pdv_teclas.py"""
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
    pg.evaluate("""() => { const kg = tabela('unidades').todos().find(u => u.fracionavel) ?? tabela('unidades').salvar({sigla:'KG', descricao:'QUILO', fracionavel:true}), un = tabela('unidades').todos().find(u => !u.fracionavel);
      tabela('produtos').salvar({id:'P1', codigo:'10', descricao:'ARROZ 5KG', precoVarejo:2500, ativo:true, estoque:50, unidadeId:un?.id, flags:{}});
      tabela('produtos').salvar({id:'P2', codigo:'11', descricao:'CORDA (METRO)', precoVarejo:350, ativo:true, estoque:500, unidadeId:kg.id, flags:{}});
      tabela('produtos').salvar({id:'P3', codigo:'12', descricao:'PICANHA KG', precoVarejo:8990, ativo:true, estoque:50, unidadeId:kg.id, flags:{balanca:true}});
      tabela('produtos').salvar({id:'P4', codigo:'13', descricao:'QUEIJO COALHO KG', precoVarejo:4500, ativo:true, estoque:50, unidadeId:kg.id, flags:{balanca:true, soBalanca:true}});
      tabela('caixas').salvar({id:'cx', data:new Date().toISOString(), caixa:'1', operador:'t', abertura:0, aberto:true});
      window.__lib = []; window.liberar = async (g, i, d) => { __lib.push(i); return 'gerente'; }; window.lerPesoBalanca = async () => 1.234; }""")
    pg.evaluate("abrirPdv()"); pg.wait_for_timeout(600); pg.evaluate("pdv.caixa = tabela('caixas').porId('cx')")
    def digitar(t):
        pg.fill('#pdvCodigo', t); pg.press('#pdvCodigo', 'Enter'); pg.wait_for_timeout(450)
    def dlg():
        return pg.inner_text('dialog.pdv-dlg[open]') if pg.query_selector('dialog.pdv-dlg[open]') else ''
    def fechar():
        for dd in pg.query_selector_all('dialog.pdv-dlg[open]'): pg.evaluate("d => { d.close(); d.remove(); }", dd)
        pg.wait_for_timeout(100)
    msg = lambda: pg.inner_text('#pdvMsg').lower()
    # ---- funções pelo número com barra ----
    digitar('98/'); ok('Pesquisa de vendas' in dlg(), '98/ abre a função 98 (Pesquisa de vendas)'); fechar()
    digitar('/24'); ok('Resumo' in dlg() or 'resumo' in dlg().lower(), '/24 também funciona (Resumo de caixa)', dlg()[:40].replace('\n', ' ')); fechar()
    digitar('777/'); ok('não há função 777' in msg(), 'função que não existe avisa')
    # ---- letras de atalho pelo teclado ----
    pg.evaluate("adicionarItemPdv(porIdProduto('P1'), 1)"); pg.wait_for_timeout(300); pg.focus('#pdvCodigo')
    pg.keyboard.press('q'); pg.wait_for_timeout(300); ok(dlg() == '' and pg.input_value('#pdvCodigo') == 'q', 'Q desligado em Botões da tela: a letra vira texto (busca de produto)'); fechar(); pg.fill('#pdvCodigo', '')
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), btn_Q:true, btn_V:true})"); pg.focus('#pdvCodigo')
    for k, esperado in [('d', 'Desconto'), ('q', 'Quantidade'), ('v', 'Pesquisa de vendas'), ('r', 'Reimpress')]:
        pg.keyboard.press(k); pg.wait_for_timeout(400); t = dlg()
        ok(esperado.lower() in t.lower() or (k == 'r' and 'venda' in (t + msg())), f'tecla {k.upper()} aciona {esperado}', t[:40].replace('\n', ' ')); fechar(); pg.focus('#pdvCodigo')
    # ---- botões por modo fiscal ----
    ks = lambda: pg.evaluate("desenharBotoesPdv(), [...document.querySelectorAll('#pdvBotoes [data-k]')].map(b => b.dataset.k)")
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), btn_Q:undefined, btn_V:undefined})")
    k0 = ks(); ok(k0 == ['F1', 'F2', 'F3', 'F4', 'F6', 'F8', 'F9', 'F10', 'F11', 'F12', 'D', 'R'], 'padrão: os 12 botões de antes', k0)
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), btn_F7:true, btn_Q:true, btn_V:true})")
    k1 = ks(); ok('F6' in k1 and 'F7' in k1 and 'Q' in k1 and 'V' in k1, 'marcando F7, Q e V eles aparecem', k1)
    pg.evaluate("const c = cfgLer('pdv'); for (const [k] of BOTOES_PDV) c['btn_' + k] = false; armazem.gravar('2kstore.cfg.pdv', c)")
    ok(ks() == [] and pg.evaluate("el('pdvBotoes').hidden"), 'desmarcando tudo a tela fica sem botões')
    pg.screenshot(path='/tmp/teclas-sem-botoes.png')
    pg.keyboard.press('F2'); pg.wait_for_timeout(400); ok('Pesquisar produto' in dlg(), 'sem botões, as teclas F continuam valendo'); fechar()
    pg.evaluate("const c = cfgLer('pdv'); for (const [k] of BOTOES_PDV) delete c['btn_' + k]; c.btn_F7 = true; armazem.gravar('2kstore.cfg.pdv', c)")
    pg.screenshot(path='/tmp/teclas-botoes.png')
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), modoFiscal:'naoFiscal'})"); k2 = ks(); ok('F7' not in k2 and 'F6' in k2, 'só não fiscal: F7 oculto')
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), modoFiscal:'fiscal'})"); k3 = ks(); ok('F6' not in k3 and k3.count('F7') == 1, 'só fiscal: F6 oculto, um F7', k3)
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), modoFiscal:'operador'})"); ks()
    # ---- quantidade × código ----
    digitar('3*10'); it = pg.evaluate("ativosPdv().slice(-1)[0]"); ok(it['qtd'] == 3 and it['produtoId'] == 'P1', '3*10 lança 3 unidades')
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), qtdMultiplicar:false})"); n0 = pg.evaluate("ativosPdv().length")
    digitar('2*10'); ok(pg.evaluate("ativosPdv().length") == n0 and 'desligada' in msg(), 'desligado: 2*10 não lança')
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), qtdMultiplicar:true})")
    # ---- KG / metro digitado ----
    digitar('2,5*11'); ok(pg.evaluate("ativosPdv().slice(-1)[0].qtd") == 2.5, 'permitir: 2,5 metros digitado')
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), qtdFracionada:'bloquear'})"); n0 = pg.evaluate("ativosPdv().length")
    digitar('1,5*11'); ok(pg.evaluate("ativosPdv().length") == n0 and 'não é permitido digitar' in msg(), 'bloquear: quantidade digitada em KG/M recusada')
    digitar('11'); ok(pg.evaluate("ativosPdv().length") == n0 + 1, 'sem digitar quantidade, o item de metro entra normal (1)')
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), qtdFracionada:'senha'})"); digitar('0,75*11')
    ok(pg.evaluate("ativosPdv().slice(-1)[0].qtd") == 0.75 and 'Quantidade digitada' in pg.evaluate("__lib"), 'senha: pede a liberação do gerente')
    # ---- balança ----
    digitar('12'); pg.wait_for_selector('dialog.pdv-dlg[open] [name=q]'); pg.fill('dialog.pdv-dlg[open] [name=q]', '0,500'); pg.click('dialog.pdv-dlg[open] .rodape button:not([data-x])'); pg.wait_for_timeout(400)
    ok(pg.evaluate("ativosPdv().slice(-1)[0].qtd") == 0.5, 'balança "permitir": peso digitado aceito')
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), pesoDigitado:'senha'})"); pg.evaluate("__lib = []")
    digitar('12'); pg.fill('dialog.pdv-dlg[open] [name=q]', '0,800'); pg.click('dialog.pdv-dlg[open] .rodape button:not([data-x])'); pg.wait_for_timeout(400)
    ok(pg.evaluate("ativosPdv().slice(-1)[0].qtd") == 0.8 and pg.evaluate("__lib") == ['Peso digitado'], 'balança "senha": peso digitado pede o gerente')
    digitar('12'); pg.click('#pesoLer'); pg.wait_for_timeout(200); pg.click('dialog.pdv-dlg[open] .rodape button:not([data-x])'); pg.wait_for_timeout(400)
    ok(pg.evaluate("ativosPdv().slice(-1)[0].qtd") == 1.234 and pg.evaluate("__lib") == ['Peso digitado'], 'peso lido da balança não pede senha')
    digitar('13'); pg.wait_for_timeout(400)
    ok(pg.evaluate("document.querySelector('dialog.pdv-dlg[open] [name=q]').readOnly") and pg.input_value('dialog.pdv-dlg[open] [name=q]') == '1,234', '"Só aceita peso da balança": campo travado, lê sozinho')
    pg.screenshot(path='/tmp/teclas-so-balanca.png')
    pg.evaluate("document.querySelector('dialog.pdv-dlg[open] [name=q]').value = '9'; document.querySelector('dialog.pdv-dlg[open] [name=q]').dispatchEvent(new Event('input'))")
    pg.click('dialog.pdv-dlg[open] .rodape button:not([data-x])'); pg.wait_for_timeout(300)
    ok('balança' in pg.inner_text('dialog.pdv-dlg[open] .erro'), 'valor mexido à mão não passa: exige ler na balança'); fechar()
    pg.evaluate("() => { window.lerPesoBalanca = async () => { throw new Error('Balança não respondeu.'); }; }"); digitar('13'); pg.wait_for_timeout(300)
    ok('não respondeu' in pg.inner_text('dialog.pdv-dlg[open] .erro'), 'balança desligada: avisa e não deixa digitar'); fechar()
    print('erros', erros); b.close()
sys.exit(1 if falhas or erros else 0)
