import sys, os
from playwright.sync_api import sync_playwright
RAIZ = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/2kstore'
FLAG = '/tmp/2kstore-sefaz-fora.flag'
erros=[]
if os.path.exists(FLAG): os.remove(FLAG)
def ok(cond, txt):
    print(('OK   ' if cond else 'FALHA'), txt)
    if not cond: erros.append(txt)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page(viewport={'width':1280,'height':850})
    pg.on('pageerror', lambda e: erros.append('pageerror: '+str(e)))
    pg.goto(f'file://{RAIZ}/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1500); pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()"); pg.wait_for_timeout(500)
    pg.evaluate("""()=>{ localStorage.setItem('2kstore.cfg.fiscalPonte', JSON.stringify({url:'http://127.0.0.1:3559', serieNfe:'1', serieNfce:'1'}));
      armazem.gravar('2kstore.cfg.loja',{...cfgLer('loja'), razao:'Loja Teste LTDA',fantasia:'Loja Teste',cnpj:'11.222.333/0001-81',ie:'123456789',ibge:'2304400',uf:'CE',cidade:'Fortaleza',endereco:'Rua A',numero:'10',bairro:'Centro',cep:'60000000',telefone:'85999990000',regime:'Simples Nacional',csc:'123', idCsc:'1'});
      const t = tabela('tribEstadual').todos().find(x=>x.codigo==='102') ?? tabela('tribEstadual').todos()[0], f = tabela('tribFederal').todos()[0];
      tabela('produtos').salvar({id:'P1',codigo:'20',descricao:'Coxinha',precoVarejo:800,custo:300,ativo:true,ncm:'21069090',estadualId:t?.id,pisId:f?.id,cofinsId:f?.id,flags:{},componentes:[]}); }""")
    def emitir65():
        return pg.evaluate("emitirNota({modelo:65, itens:[{produto:porIdProduto('P1'), qtd:2, preco:800}], dest:{}, pagamentos:[{forma:'DINHEIRO', valor:1600}]}).then(n=>n, e=>({erro:e.message}))")
    n=emitir65(); ok(n.get('status')=='autorizada', f"NFC-e normal autorizada: {n.get('status')} {n.get('erro','')}")
    # SEFAZ fora -> contingencia
    open(FLAG,'w').close()
    n2=emitir65(); ok(n2.get('status')=='contingencia', f"SEFAZ fora → contingência: {n2.get('status')} {n2.get('erro','')} {n2.get('motivo','')[:80]}")
    ok(n2.get('chave','')[34:35]=='9', f"chave com tpEmis 9: {n2.get('chave')}")
    ok('tpEmis=9' in n2.get('ini','') and 'dhCont=' in n2.get('ini','') and 'xJust=' in n2.get('ini',''), 'INI com tpEmis, dhCont e xJust')
    ok(n2.get('numero')==n.get('numero')+1, f"número seguido: {n.get('numero')} → {n2.get('numero')}")
    r=pg.evaluate("transmitirContingencias()"); ok(r['foraDoAr'] and r['restantes']==1, f"transmitir com SEFAZ fora mantém: {r}")
    ok('contingência' in pg.evaluate("avisoContingencia()"), 'aviso de contingência: '+pg.evaluate("avisoContingencia()"))
    os.remove(FLAG)
    r=pg.evaluate("transmitirContingencias()"); ok(r['autorizadas']==1 and r['restantes']==0, f"SEFAZ volta → transmitida: {r}")
    st=pg.evaluate(f"tabela('notasFiscais').porId('{n2['id']}').status"); ok(st=='autorizada', 'nota de contingência ficou autorizada')
    # contingencia desligada
    pg.evaluate("localStorage.setItem('2kstore.cfg.fiscalPonte', JSON.stringify({...fiscalPonte(), contingencia:'nao'}))"); open(FLAG,'w').close()
    n3=emitir65(); ok(n3.get('status')=='pendente', f"contingência desligada fica pendente: {n3.get('status')}"); os.remove(FLAG)
    pg.evaluate("localStorage.setItem('2kstore.cfg.fiscalPonte', JSON.stringify({...fiscalPonte(), contingencia:'sim'}))")
    # CC-e
    n55=pg.evaluate("emitirNota({modelo:55, itens:[{produto:porIdProduto('P1'), qtd:1, preco:800}], dest:{nome:'Cliente SA', documento:'45.723.174/0001-10', uf:'CE', cep:'60000000', logradouro:'Rua B', numero:'1', bairro:'Centro', cidade:'Fortaleza', ibge:'2304400'}, pagamentos:[{forma:'DINHEIRO', valor:800}]}).then(n=>n, e=>({erro:e.message}))")
    ok(n55.get('status')=='autorizada', f"NF-e autorizada: {n55.get('status')} {n55.get('erro','')}")
    e=pg.evaluate(f"cartaCorrecao(tabela('notasFiscais').porId('{n55.get('id')}'), 'curto').then(()=>'',e=>e.message)"); ok('15 caracteres' in e, 'CC-e curta recusada: '+e)
    e=pg.evaluate(f"cartaCorrecao(tabela('notasFiscais').porId('{n['id']}'), 'Texto de correcao valido aqui').then(()=>'',e=>e.message)"); ok('NF-e (modelo 55)' in e, 'CC-e na NFC-e recusada: '+e)
    c=pg.evaluate(f"cartaCorrecao(tabela('notasFiscais').porId('{n55.get('id')}'), 'Onde se le placa ABC1234 leia-se ABC1D34').then(r=>r.cces,e=>e.message)")
    ok(isinstance(c,list) and c[0]['seq']==1 and c[0]['protocolo'], f'CC-e 1 registrada: {c}')
    c=pg.evaluate(f"cartaCorrecao(tabela('notasFiscais').porId('{n55.get('id')}'), 'Onde se le placa ABC1234 leia-se ABC1D34; volumes 2').then(r=>r.cces.length,e=>e.message)"); ok(c==2, f'CC-e 2 com seq 2: {c}')
    # Inutilizacao
    prox=pg.evaluate("proximoNumero(65,'1')")
    e=pg.evaluate(f"inutilizarNumeros({{modelo:65, serie:'1', inicio:{n['numero']}, fim:{n['numero']}, justificativa:'Numeracao pulada por falha'}}).then(()=>'',e=>e.message)"); ok('já foi usado' in e, 'não inutiliza número usado: '+e)
    i=pg.evaluate(f"inutilizarNumeros({{modelo:65, serie:'1', inicio:{prox}, fim:{prox+2}, justificativa:'Numeracao pulada por falha'}}).then(r=>r,e=>({{erro:e.message}}))")
    ok(i.get('protocolo'), f"inutilização registrada: {i}")
    px=pg.evaluate("proximoNumero(65,'1')"); ok(px==prox+3, f"próximo número pula a faixa: {prox} → {px}")
    # tela
    pg.evaluate("location.hash='#notas-fiscais/notas'"); pg.wait_for_timeout(600)
    txt=pg.inner_text('body'); ok(all(x in txt for x in ['Carta de correção','Inutilizar números','Transmitir contingência','Reimprimir DANFE']), 'botões na tela de notas')
    pg.screenshot(path='/tmp/tst/notas.png')
    pg.click('#tb-inut'); pg.wait_for_timeout(300); pg.screenshot(path='/tmp/tst/inut.png'); ok(pg.is_visible('#dlgForm[open]'), 'janela de inutilização abre')
    pg.keyboard.press('Escape')
    rel=pg.evaluate("(()=>{ periodoRel.de='2000-01-01'; periodoRel.ate='2100-01-01'; return relatoriosCatalogo.find(r=>r.id==='inutilizacoes').gerar().linhas.length })()"); ok(rel==3, f'relatório lista 1 inutilização + 2 CC-e: {rel}')
    ok(any(f[0]==206 for f in pg.evaluate("FUNCOES_PDV.map(f=>[f[0],f[1]])")), 'função 206 no caixa')
    b.close()
print('\nERROS:', erros if erros else 'nenhum')
sys.exit(1 if erros else 0)
