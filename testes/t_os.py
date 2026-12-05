import os
import json
from playwright.sync_api import sync_playwright
erros=[]
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1280,'height':850})
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.on('console', lambda m: erros.append(m.text) if m.type=='error' and 'ERR_' not in m.text and 'Failed to load' not in m.text else None)
    pg.goto('file://' + os.path.abspath(os.path.join(os.path.dirname(__file__), '..')) + '/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1500); pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()"); pg.wait_for_timeout(500)
    pg.evaluate("""()=>{ localStorage.setItem('2kstore.cfg.fiscalPonte', JSON.stringify({url:'http://127.0.0.1:3539'}));
      armazem.gravar('2kstore.cfg.loja',{razao:'Assist Tech LTDA',fantasia:'Assist Tech',cnpj:'12345678000199',im:'123456',codMunicipio:'2304400',uf:'CE',cidade:'Fortaleza',endereco:'Rua A',numero:'10',bairro:'Centro',telefone:'85999990000'});
      armazem.gravar('2kstore.cfg.nfse',{modo:'acbr',itemLista:'14.01',cnae:'9521500',codTribMunicipio:'1401',aliquota:2,exigibilidade:'1',optanteSimples:true,serieRps:'1'});
      tabela('funcionarios').salvar({id:'f1',codigo:'1',nome:'Téc João',ativo:true});
      tabela('produtos').salvar({id:'P1',codigo:'20',descricao:'Tela LCD A10',precoVarejo:15000,custo:8000,ativo:true,estoque:5});
      tabela('formasPagamento').todos().length || null; }""")
    pg.evaluate("location.hash='#os'"); pg.wait_for_timeout(500)
    print('menu início tem OS:', pg.evaluate("modulosVisiveis().some(m=>m.id==='os')"))
    pg.click('#osNova'); pg.wait_for_timeout(300)
    # tenta salvar vazio -> orientação
    pg.click('#osSalvar'); pg.wait_for_timeout(300); print('erro vazio:', pg.inner_text('#osErro'))
    pg.fill('dialog[open] input[name=cliente], dialog[open] textarea[name=cliente], dialog[open] select[name=cliente]','Maria Silva'); pg.fill('dialog[open] input[name=fone], dialog[open] textarea[name=fone], dialog[open] select[name=fone]','85988887777'); pg.fill('dialog[open] input[name=tipo]','Celular'); pg.fill('dialog[open] input[name=marca], dialog[open] textarea[name=marca], dialog[open] select[name=marca]','Samsung'); pg.fill('dialog[open] input[name=modelo], dialog[open] textarea[name=modelo], dialog[open] select[name=modelo]','A10'); pg.fill('dialog[open] input[name=defeito], dialog[open] textarea[name=defeito], dialog[open] select[name=defeito]','Tela quebrada')
    pg.select_option('dialog[open] input[name=tecnico], dialog[open] textarea[name=tecnico], dialog[open] select[name=tecnico]','Téc João')
    pg.fill('#iDesc','Troca de tela (mão de obra)'); pg.fill('#iPreco','80,00'); pg.click('#iAdd')
    pg.select_option('#iTipo','peca'); pg.fill('#iDesc','20 · Tela LCD A10'); pg.dispatch_event('#iDesc','change'); pg.click('#iAdd'); pg.wait_for_timeout(200)
    print('total:', pg.inner_text('#osTot'))
    pg.screenshot(path='/tmp/os_dialogo.png')
    pg.click('#osSalvar'); pg.wait_for_timeout(500)
    o=pg.evaluate("tabOS().todos()[0]"); print('OS', o['numero'], o['status'], o['clienteId'] is not None, len(o['itens']))
    # fluxo: orçamento -> aprovado -> pronto -> faturar
    pg.evaluate("void mudarStatusOS(tabOS().todos()[0],'orcamento')"); pg.evaluate("void mudarStatusOS(tabOS().todos()[0],'aprovado')"); pg.evaluate("void mudarStatusOS(tabOS().todos()[0],'pronto')")
    print('entregar sem faturar:', pg.evaluate("mudarStatusOS(tabOS().todos()[0],'entregue').then(()=>'ok',e=>e.message)"))
    print('status', pg.evaluate("tabOS().todos()[0].status"))
    pg.evaluate("faturarOS(tabOS().todos()[0].id)"); pg.wait_for_timeout(400)
    pg.screenshot(path='/tmp/os_faturar.png')
    pg.evaluate("document.querySelector('#dlgForm #fgOk, #fgOk').click()"); pg.wait_for_timeout(600)
    o=pg.evaluate("tabOS().todos()[0]"); v=pg.evaluate("tabela('vendas').porId(tabOS().todos()[0].vendaId)")
    print('faturada:', o['status'], 'venda', v['numero'], v['canal'], v['total'], 'estoque peça', pg.evaluate("porIdProduto('P1').estoque"))
    # NFS-e via ponte (mock)
    pg.evaluate("emitirNfseDaOS(tabOS().todos()[0].id)"); pg.wait_for_timeout(400)
    pg.evaluate("document.querySelector('#fgOk').click()"); pg.wait_for_timeout(1500)
    n=pg.evaluate("tabNfse().todos()[0]"); print('NFS-e', n['status'], n.get('numeroNota'), n['valor'], n.get('link'))
    print('2ª emissão bloqueada:', pg.evaluate("emitirNfseDaOS(tabOS().todos()[0].id), document.getElementById('aviso').textContent"))
    pg.evaluate("location.hash='#os/nfse'"); pg.wait_for_timeout(500); pg.screenshot(path='/tmp/nfse.png')
    print('rota nfse ok', pg.evaluate("document.body.innerText.includes('NFS-e')"))
    # lista de OS
    pg.evaluate("location.hash='#os'"); pg.wait_for_timeout(500); pg.screenshot(path='/tmp/os_lista.png')
    # ENTREGA
    pg.evaluate("location.hash='#entrega'"); pg.wait_for_timeout(500); pg.click('#enNova'); pg.wait_for_timeout(300)
    pg.click('#enSalvar'); print('entrega vazio:', pg.inner_text('#enErro'))
    pg.fill('dialog[open] input[name=cliente], dialog[open] textarea[name=cliente], dialog[open] select[name=cliente]','Ana Souza'); pg.fill('dialog[open] input[name=fone], dialog[open] textarea[name=fone], dialog[open] select[name=fone]','85977776666'); pg.fill('dialog[open] input[name=endereco], dialog[open] textarea[name=endereco], dialog[open] select[name=endereco]','Rua das Flores'); pg.fill('dialog[open] input[name=numeroEnd], dialog[open] textarea[name=numeroEnd], dialog[open] select[name=numeroEnd]','55'); pg.fill('dialog[open] input[name=bairro], dialog[open] textarea[name=bairro], dialog[open] select[name=bairro]','Aldeota'); pg.fill('dialog[open] input[name=itens], dialog[open] textarea[name=itens], dialog[open] select[name=itens]','2 vestidos'); pg.fill('dialog[open] input[name=valor], dialog[open] textarea[name=valor], dialog[open] select[name=valor]','180,00'); pg.fill('dialog[open] input[name=taxa], dialog[open] textarea[name=taxa], dialog[open] select[name=taxa]','8,00'); pg.check('dialog[open] input[name=cobrar], dialog[open] textarea[name=cobrar], dialog[open] select[name=cobrar]'); pg.fill('dialog[open] input[name=formaCobranca], dialog[open] textarea[name=formaCobranca], dialog[open] select[name=formaCobranca]','Dinheiro'); pg.fill('dialog[open] input[name=trocoPara], dialog[open] textarea[name=trocoPara], dialog[open] select[name=trocoPara]','200,00')
    pg.select_option('dialog[open] input[name=entregador], dialog[open] textarea[name=entregador], dialog[open] select[name=entregador]','Téc João'); pg.click('#enSalvar'); pg.wait_for_timeout(400)
    e=pg.evaluate("tabEntregas().todos()[0]"); print('entrega', e['numero'], e['status'], e['codigo'], e['cobrar'])
    pg.evaluate("tabEntregas().salvar({id:tabEntregas().todos()[0].id,status:'saiu'})")
    r=pg.evaluate("(async()=>{ void confirmarEntrega(tabEntregas().todos()[0].id); await new Promise(r=>setTimeout(r,300)); document.querySelector('[name=codigo]').value='0000'; document.querySelector('#fgOk').click(); await new Promise(r=>setTimeout(r,400)); return document.getElementById('fgErro').textContent })()"); print('código errado:', r)
    cod=pg.evaluate("tabEntregas().todos()[0].codigo")
    pg.evaluate("(c)=>{ document.querySelector('[name=codigo]').value=c; document.querySelector('#fgOk').click(); }", cod); pg.wait_for_timeout(600)
    e=pg.evaluate("tabEntregas().todos()[0]"); print('entregue', e['status'], e.get('recebido'), e.get('acertado'))
    pg.evaluate("location.hash='#entrega'"); pg.wait_for_timeout(400); pg.screenshot(path='/tmp/entrega.png')
    # implantação esconde
    pg.evaluate("armazem.gravar('2kstore.cfg.implantacao',{configurado:true,ativos:{pdv:true}}); location.hash='#inicio'; ir()"); pg.wait_for_timeout(400)
    print('menu só PDV:', pg.evaluate("[...document.querySelectorAll('#grade .cartao-nome')].map(x=>x.textContent)"))
    print('erros', erros); b.close()
