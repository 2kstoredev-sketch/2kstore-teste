import os
# Layout do PDV: barra de modos não cobre o total; visuais cards/balões/lista em mesa, comanda e delivery.
import json
from playwright.sync_api import sync_playwright
erros=[]
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_context(viewport={'width':1280,'height':720}).new_page(); pg.set_default_timeout(5000)
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.goto('file://' + os.path.abspath(os.path.join(os.path.dirname(__file__), '..')) + '/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')")
    pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1200)
    pg.evaluate("""()=>{ tabela('produtos').salvar({id:'P1', codigo:'10', descricao:'Suco', precoVarejo:800, ativo:true, estoque:20});
      for (const n of ['1','2','3','4','5','6']) { const c=garantirContaSalao('mesa',n); lancarItemSalao(c, porIdProduto('P1'), Number(n), '', 'Caixa'); }
      const c=garantirContaSalao('comanda','12'); lancarItemSalao(c, porIdProduto('P1'), 2, '', 'Caixa');
      for (let i=1;i<=4;i++) tabDelivery().salvar({numero:'D'+i, clienteNome:'Cliente '+i, tel:'8598765000'+i, status:i<3?'processo':'transito', pedidoEm:new Date(Date.now()-i*14*60000).toISOString(), itens:[{descricao:'Pizza', qtd:1, preco:4500}], taxa:500}); abrirPdv(); }""")
    pg.wait_for_timeout(500)
    def sobrepoe():
        # a barra não pode cruzar o total
        return pg.evaluate("""()=>{ const a=document.getElementById('pdvModos').getBoundingClientRect(), t=document.getElementById('pdvTotal').getBoundingClientRect(); return a.top>=t.bottom-0.5 }""")
    print('PDV barra abaixo do total:', sobrepoe())
    for modo in ['pdv','mesa','comanda','delivery']:
        pg.click(f'#pdvModos [data-m={modo}]'); pg.wait_for_timeout(400)
        for v in (['cards','baloes','lista'] if modo!='pdv' else [None]):
            if v: pg.click(f'#pdvVis [data-v={v}]'); pg.wait_for_timeout(250)
            alvo={'mesa':'#salao','comanda':'#salao','delivery':'#delivery','pdv':'#pdv'}[modo]
            ok=pg.evaluate("""([a])=>{ const e=document.querySelector(a).getBoundingClientRect(), bar=document.getElementById('pdvModos').getBoundingClientRect(); return e.bottom<=bar.top+0.5 || a==='#pdv' }""",[alvo])
            print(modo, v, 'tela acima da barra:', ok, 'vis=', pg.evaluate("[document.getElementById('salao').dataset.vis, document.getElementById('delivery').dataset.vis]"))
            pg.screenshot(path=f'/tmp/vis/{modo}_{v}.png')
    # preferência persiste
    pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1000); pg.evaluate("abrirPdv()"); pg.click('#pdvModos [data-m=delivery]'); print('persistiu delivery:', pg.evaluate("document.getElementById('delivery').dataset.vis"))
    # diálogo de aparência
    pg.evaluate("void aparenciaPdv()"); pg.wait_for_timeout(300); pg.select_option('dialog[open] [data-vis=mesa]','baloes'); print('via dialogo mesa:', pg.evaluate("pdvPrefs.ler('vis-mesa')")); pg.screenshot(path='/tmp/vis/dialogo.png')
    b.close()
print('ERROS JS:', erros)
