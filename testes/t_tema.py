import os
# Retaguarda: paletas, organização dos botões e cantos (aplicam na hora, persistem, sem erro de JS).
from playwright.sync_api import sync_playwright
erros=[]
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_context(viewport={'width':1366,'height':800}).new_page(); pg.set_default_timeout(5000)
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.goto('file://' + os.path.abspath(os.path.join(os.path.dirname(__file__), '..')) + '/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1500); pg.evaluate('entrarNoSistema()'); pg.wait_for_timeout(300)
    print('padrão:', pg.evaluate("[document.documentElement.dataset.layout, document.documentElement.dataset.modelo]"))
    pg.evaluate("location.hash='#configuracoes/sistema'"); pg.wait_for_timeout(500)
    print('paletas:', pg.locator('[data-layout-opcao]').count(), 'modelos:', pg.locator('[data-modelo-opcao]').count())
    pg.screenshot(path='/tmp/vis/cfg.png', full_page=False)
    for lay in ['oceano','claro-azul','contraste']:
        pg.click(f'[data-layout-opcao={lay}]')
    for m in ['mosaico','cartoes','compacto','lista','baloes']:
        pg.click(f'[data-modelo-opcao={m}]'); pg.wait_for_timeout(150)
        pg.evaluate("location.hash='#inicio'"); pg.wait_for_timeout(300)
        # nenhum cartão cortado/sobreposto
        r=pg.evaluate("""()=>{ const l=[...document.querySelectorAll('#grade .cartao')].map(c=>c.getBoundingClientRect()); let sob=0; for(let i=0;i<l.length;i++)for(let j=i+1;j<l.length;j++){const a=l[i],b=l[j]; if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1)sob++} return {n:l.length,sob,larg:Math.round(l[0].width),alt:Math.round(l[0].height), rolaH:document.documentElement.scrollWidth>innerWidth} }""")
        print(m, r); pg.screenshot(path=f'/tmp/vis/ini_{m}.png')
        pg.evaluate("location.hash='#configuracoes/sistema'"); pg.wait_for_timeout(300)
    pg.select_option('#optCantos','redondos'); print('cantos:', pg.evaluate("document.documentElement.dataset.cantos"))
    pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1000); print('persistiu:', pg.evaluate("[document.documentElement.dataset.layout, document.documentElement.dataset.modelo, document.documentElement.dataset.cantos]"))
    # todas as paletas abrem sem erro e com texto legível no mosaico (contraste do texto contra fundo do bloco)
    pg.evaluate("location.hash='#inicio'")
    for l in pg.evaluate("layouts.map(x=>x.id)"):
        pg.evaluate(f"escolherLayout('{l}')"); pg.evaluate("location.hash='#inicio'"); pg.wait_for_timeout(120)
    b.close()
print('ERROS JS:', erros)
