import os
import json
from playwright.sync_api import sync_playwright
erros=[]
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1280,'height':800})
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.on('console', lambda m: erros.append(m.text) if m.type=='error' and 'ERR_' not in m.text and 'Failed to load' not in m.text else None)
    pg.on('dialog', lambda d: d.accept())
    pg.goto('file://' + os.path.abspath(os.path.join(os.path.dirname(__file__), '..')) + '/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(800)
    pg.evaluate("""()=>{ armazem.gravar('2kstore.cfg.tef',{ativo:true,url:'http://127.0.0.1:3737',token:'',imprimirComprovante:false});
      tabela('formasPagamento').todos().forEach(f=>{ if(/CARTAO/.test(f.descricao)) tabela('formasPagamento').salvar({id:f.id, integrado:true}); });
      tabela('produtos').salvar({id:'P1', codigo:'10', descricao:'Camisa', precoVarejo:4590, ativo:true, estoque:20});
      tabela('caixas').salvar({id:'cx', data:new Date().toISOString(), caixa:'1', operador:'t', abertura:0, aberto:true}); }""")
    pg.evaluate("abrirPdv()"); pg.wait_for_timeout(700)
    pg.evaluate("adicionarItemPdv(porIdProduto('P1'),1)"); pg.wait_for_timeout(300)
    # venda aprovada
    pg.evaluate("void finalizarPdv(false)"); pg.wait_for_timeout(500)
    pg.evaluate("[...document.querySelectorAll('#pgFormas button')].find(b=>/CREDITO/.test(b.textContent)).click()"); pg.wait_for_timeout(300)
    pg.screenshot(path='/tmp/tef_aguarde.png')
    pg.wait_for_timeout(1500)
    print('lançado', pg.evaluate("document.querySelector('#pgL').innerText"), 'concluir habilitado:', pg.evaluate("!document.querySelector('#pgOk').disabled"))
    pg.evaluate("document.querySelector('#pgImp').checked=false; document.querySelector('#pgOk').click()"); pg.wait_for_timeout(1500)
    v=pg.evaluate("tabela('vendas').todos().slice(-1)[0]"); print('pagamento', v['pagamentos'])
    print('pendências na ponte', pg.evaluate("tefChamar({acao:'pendentes'}).then(r=>r.pendentes.length)"))
    # venda negada (valor termina em 13): preço 11,13
    pg.evaluate("tabela('produtos').salvar({id:'P2', codigo:'11', descricao:'Item13', precoVarejo:1113, ativo:true, estoque:20})")
    pg.evaluate("adicionarItemPdv(porIdProduto('P2'),1)"); pg.evaluate("void finalizarPdv(false)"); pg.wait_for_timeout(500)
    pg.evaluate("[...document.querySelectorAll('#pgFormas button')].find(b=>/DEBITO/.test(b.textContent)).click()"); pg.wait_for_timeout(1800)
    print('negada → tela de alerta:', pg.evaluate("[...document.querySelectorAll('dialog[open]')].map(d=>d.innerText.slice(0,120))"))
    pg.screenshot(path='/tmp/tef_negada.png')
    # cancelar pagamento lançado desfaz (NCN)
    pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>{const b=d.querySelector('button');})")
    print('erros', erros); b.close()
