import os
import json
from playwright.sync_api import sync_playwright
erros=[]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':800}); g=ctx.new_page()
    g.goto('file://' + os.path.abspath(os.path.join(os.path.dirname(__file__), '..')) + '/kpixel/index.html')
    g.click('#bCfg'); g.set_input_files('#chave','/mnt/user-data/outputs/chave-privada-licenca-KINFOR.json'); g.wait_for_timeout(300)
    g.fill('#razao','Loja Moda Bela LTDA'); g.fill('#doc','11.222.333/0001-44'); g.fill('#endereco','Rua B, 1'); g.fill('#repres','Maria'); g.fill('#fone','85999990000'); g.click('[data-p=varejo]'); g.click('#gLic'); g.wait_for_timeout(300)
    cod=g.input_value('#saida'); print('código', cod[:30], len(cod))
    with ctx.expect_page() as np: g.click('#gPrev')
    c=np.value; c.wait_for_timeout(300); print('contrato tem cliente:', 'Loja Moda Bela' in c.content(), 'módulos:', c.content().count('<li>'))
    pg=ctx.new_page(); pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.on('console', lambda m: erros.append(m.text) if m.type=='error' and 'ERR_' not in m.text and 'Failed to load' not in m.text else None)
    pg.goto('file://' + os.path.abspath(os.path.join(os.path.dirname(__file__), '..')) + '/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(900)
    print('menu antes', pg.evaluate("[...document.querySelectorAll('#grade .cartao-nome')].map(x=>x.textContent)"))
    # código adulterado
    ruim=cod[:-6]+'AAAAAA'
    try: print('forjado:', pg.evaluate("(c)=>licVerificar(c).then(()=>'ACEITOU',e=>e.message)", ruim))
    except Exception as e: print(e)
    pg.evaluate("(c)=>licVerificar(c).then(l=>{armazem.gravar(LIC_CHAVE,{codigo:c}); licAplicar(l)})", cod)
    pg.evaluate("armazem.gravar('2kstore.cfg.implantacao',{configurado:true, ativos:{pdv:true,tef:true,notas:true,entrega:true,financeiro:true,estoque:true}})")
    pg.evaluate("location.hash='#inicio'; ir()"); pg.wait_for_timeout(500)
    print('menu varejo', pg.evaluate("[...document.querySelectorAll('#grade .cartao-nome')].map(x=>x.textContent)"))
    print('mesa liberada?', pg.evaluate("moduloAtivo('mesa')"), 'os?', pg.evaluate("moduloAtivo('os')"), 'rota pre-vendas', pg.evaluate("rotaLiberada('vendas/pre-vendas')"))
    pg.evaluate("location.hash='#vendas'"); pg.wait_for_timeout(500)
    print('hub vendas', pg.evaluate("[...document.querySelectorAll('#grade .cartao-nome')].map(x=>x.textContent)"))
    pg.evaluate("location.hash='#configuracoes/implantacao'"); pg.wait_for_timeout(600); pg.screenshot(path='/tmp/impl.png')
    print('travados:', pg.evaluate("[...document.querySelectorAll('#fImp input:disabled')].length"))
    pg.evaluate("location.hash='#producao'"); pg.wait_for_timeout(500); print('producao bloqueada → hash', pg.evaluate("location.hash"), pg.evaluate("document.getElementById('aviso').textContent.slice(0,80)"))
    # PDV: funções filtradas
    print('funções PDV mesa?', pg.evaluate("funcoesPdvAtivas().some(f=>f[0]===204)"), 'tef?', pg.evaluate("funcoesPdvAtivas().some(f=>f[0]===88)"))
    # erro: classificação
    print('ErroOperacao é operacional', pg.evaluate("ehOperacional(new ErroOperacao('x'))"), 'TypeError bug', pg.evaluate("ehOperacional(new TypeError('x'))"), 'Error simples', pg.evaluate("ehOperacional(new Error('Informe o valor'))"))
    pg.evaluate("tratarErro('teste', new TypeError('Cannot read properties of undefined'))"); print('bug registrado', pg.evaluate("logErros.ler().slice(-1)[0].origem"), pg.evaluate("document.getElementById('aviso').textContent"))
    pg.keyboard.press('Control+Shift+E'); pg.wait_for_timeout(400); pg.screenshot(path='/tmp/erros.png'); print('painel erros', pg.evaluate("!!document.getElementById('dlgErros')"))
    print('erros', erros); b.close()
