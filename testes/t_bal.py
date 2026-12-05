import os, sys
from playwright.sync_api import sync_playwright
# Balança: peso pela ponte do ACBr (mock), etiqueta de balança no PDV, interpretação das respostas cruas e tela de diagnóstico.
# Precisa: ACBR_PORTA=3449 node ponte-acbr/mock-acbr.js  e  ACBR_PORTA=3449 PONTE_PORTA=3549 node ponte-acbr/ponte.js
RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
def ean13(doze):
    s = sum(int(d) * (3 if i % 2 else 1) for i, d in enumerate(doze)); return doze + str((10 - s % 10) % 10)
erros = []; falhas = []
def confere(nome, cond, extra=''):
    print(('OK   ' if cond else 'FALHA'), nome, extra)
    if not cond: falhas.append(nome)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width':1280, 'height':800})
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto('file://' + RAIZ + '/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1200)
    pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()"); pg.wait_for_timeout(400)
    pg.evaluate("""()=>{ localStorage.setItem('2kstore.cfg.fiscalPonte', JSON.stringify({url:'http://127.0.0.1:3549'}));
      armazem.gravar('2kstore.pdv.balanca', {metodo:'acbr'});
      armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), codBalanca:4, calcTotal:'Preço total'});
      tabela('produtos').salvar({id:'B1', codigo:'500', descricao:'Queijo coalho', precoVarejo:3990, ativo:true, estoque:20, unidadeId:'u-kg', flags:{balanca:true}, balancaCodigo:12});
      tabela('caixas').salvar({id:'cx', data:new Date().toISOString(), caixa:'1', operador:'t', abertura:0, aberto:true}); }""")
    # respostas cruas
    casos = pg.evaluate("""()=>[['\\x0200352\\x03'], ['\\x02IIIII\\x03'], ['\\x02NNNNN\\x03'], ['\\x02SSSSS\\x03'], ['\\x0200.352\\x03'], ['\\x02000000\\x03'], ['']].map(([t])=>{const r=interpretarRespostaBalanca(t); return r.estado+':'+r.peso;})""")
    confere('protocolo serial', casos == ['ok:0.352', 'instavel:0', 'negativo:0', 'sobrecarga:0', 'ok:0.352', 'zero:0', 'tempo:0'], str(casos))
    acbr = pg.evaluate("""()=>['OK: 1,234', 'OK: -1', 'OK: -2', 'OK: -9', 'OK: -10', 'OK: 0', 'ERRO: porta fechada'].map(t=>{const r=interpretarRespostaAcbrBal(t); return r.estado+':'+r.peso;})""")
    confere('códigos do ACBrBAL', acbr == ['ok:1.234', 'instavel:0', 'negativo:0', 'tempo:0', 'sobrecarga:0', 'zero:0', 'invalido:0'], str(acbr))
    # peso pela ponte
    peso = pg.evaluate("lerPesoBalanca()")
    confere('peso pela ponte ACBr', peso in (0.352, 1.105, 0.789), str(peso))
    # etiqueta: 2 + 0012 + 0001250 (R$ 12,50) + DV
    etq = ean13('2' + '0012' + '0001250')
    it = pg.evaluate(f"(()=>{{const x=itemDaEtiqueta('{etq}'); return [x.produto.id, x.qtd, x.preco, x.totalEtiqueta];}})()")
    confere('etiqueta preço total', it == ['B1', 0.313, 3990, 1250], str(it))
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), calcTotal:'Peso × preço'})")
    etq2 = ean13('2' + '0012' + '0000480')
    it2 = pg.evaluate(f"(()=>{{const x=itemDaEtiqueta('{etq2}'); return [x.qtd, x.preco];}})()")
    confere('etiqueta por peso', it2 == [0.48, 3990], str(it2))
    dv = pg.evaluate(f"(()=>{{try{{itemDaEtiqueta('{etq2[:-1]}{(int(etq2[-1])+1)%10}'); return 'sem erro';}}catch(e){{return e.message;}}}})()")
    confere('dígito errado avisa', 'verificador' in dv, dv)
    semprod = pg.evaluate(f"(()=>{{try{{itemDaEtiqueta('{ean13('2' + '0099' + '0000480')}'); return 'sem erro';}}catch(e){{return e.message;}}}})()")
    confere('código sem produto avisa', 'nenhum produto' in semprod, semprod)
    # no caixa: passar a etiqueta lança o item sem pedir peso
    pg.evaluate("abrirPdv()"); pg.wait_for_timeout(700)
    pg.fill('#pdvCodigo', etq2); pg.press('#pdvCodigo', 'Enter'); pg.wait_for_timeout(500)
    item = pg.evaluate("(()=>{const i=pdv.venda.itens.slice(-1)[0]; return i ? [i.produtoId, i.qtd, i.preco] : null;})()")
    confere('PDV lança item da etiqueta', item == ['B1', 0.48, 3990], str(item))
    confere('sem janela de peso aberta', pg.evaluate("!document.querySelector('.pdv-dlg[open]')"))
    # diagnóstico
    pg.evaluate("void configBalancaPdv()"); pg.wait_for_timeout(400)
    pg.click('#blTesta'); pg.wait_for_timeout(1200)
    txt = pg.evaluate("document.querySelector('#blPeso').textContent + ' | ' + document.querySelector('#blEstado').textContent + ' | ' + document.querySelector('#blBruto').textContent")
    confere('tela de diagnóstico lê o peso', 'kg' in txt and 'Peso estável' in txt, txt)
    pg.fill('#blEtq', etq); pg.wait_for_timeout(200)
    confere('diagnóstico decodifica etiqueta', 'Queijo coalho' in pg.evaluate("document.querySelector('#blEtqRes').textContent"))
    pg.screenshot(path='/tmp/bal_diag.png')
    print('erros de página', erros); b.close()
sys.exit(1 if falhas or erros else 0)
