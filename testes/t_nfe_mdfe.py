"""NF-e importando venda e pré-venda (estoque sem baixa dupla), NFC-e de venda com desconto e taxa de entrega,
MDF-e montado a partir das NF-e (carregamento, descargas e percurso pelos estados), recibo.
Precisa: ACBR_PORTA=3469 node ponte-acbr/mock-acbr.js  e  ACBR_PORTA=3469 PONTE_PORTA=3569 node ponte-acbr/ponte.js
python3 testes/t_nfe_mdfe.py /caminho/2kstore"""
import sys, re
from playwright.sync_api import sync_playwright
RAIZ = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/2kstore'
erros = []
def ok(c, t):
    print(('OK   ' if c else 'FALHA'), t)
    if not c: erros.append(t)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width':1280, 'height':850})
    pg.on('pageerror', lambda e: erros.append('pageerror: ' + str(e)))
    pg.goto(f'file://{RAIZ}/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1500); pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()"); pg.wait_for_timeout(500)
    pg.evaluate("""()=>{ localStorage.setItem('2kstore.cfg.fiscalPonte', JSON.stringify({url:'http://127.0.0.1:3569', serieNfe:'1', serieNfce:'1'}));
      armazem.gravar('2kstore.cfg.loja',{...cfgLer('loja'), razao:'Atacadao das Redes LTDA',fantasia:'Atacadao',cnpj:'11.222.333/0001-81',ie:'123456789',ibge:'2304400',uf:'CE',cidade:'Fortaleza',endereco:'Rua A',numero:'10',bairro:'Centro',cep:'60000000',telefone:'85999990000',regime:'Simples Nacional',csc:'123', idCsc:'1'});
      const t = tabela('tribEstadual').todos().find(x=>x.codigo==='102') ?? tabela('tribEstadual').todos()[0], f = tabela('tribFederal').todos()[0];
      const base = {ativo:true,ncm:'63014000',estadualId:t?.id,pisId:f?.id,cofinsId:f?.id,flags:{},componentes:[],estoque:100};
      tabela('produtos').salvar({...base,id:'P1',codigo:'100',descricao:'COBERTOR MICROFIBRA',precoVarejo:1800,custo:900,peso:1.2});
      tabela('produtos').salvar({...base,id:'P2',codigo:'200',descricao:'TAPETE VINIL',precoVarejo:2748,custo:1200,peso:0.8});
      tabela('pessoas').salvar({id:'C1',nome:'LOJAO PARAIBA LTDA',cpf:'45723174000110',juridica:true,rg:'163334441',cliente:true,ativo:true,cep:'58000000',endereco:'Av. Epitacio Pessoa',numero:'100',bairro:'Centro',cidade:'Joao Pessoa',uf:'PB',ibge:'2507507',email:'compras@lojao.com'});
      tabela('vendas').salvar({id:'V1',numero:501,data:new Date().toISOString(),status:'concluida',caixa:'1',operador:'MARIA',clienteNome:'LOJAO PARAIBA LTDA',clienteDoc:'45723174000110',canal:'delivery',
        entrega:{taxa:700},desconto:300,total:1800*2-300+2748+700,pagamentos:[{forma:'DINHEIRO',valor:1800*2-300+2748+700}],
        itens:[{produtoId:'P1',codigo:'100',descricao:'COBERTOR MICROFIBRA',qtd:2,preco:1800,desconto:300,custo:900},{produtoId:'P2',codigo:'200',descricao:'TAPETE VINIL',qtd:1,preco:2748,desconto:0,custo:1200}],fiscal:'nao'});
      tabela('vendasSalvas').salvar({id:'S1',data:new Date().toISOString(),operador:'ANA',total:1800*5,venda:{itens:[{produtoId:'P1',codigo:'100',descricao:'COBERTOR MICROFIBRA',qtd:5,preco:1800,desconto:0}],cliente:{nome:'LOJAO PARAIBA LTDA',doc:'45723174000110'}}});
    }""")
    est = lambda pid: pg.evaluate(f"porIdProduto('{pid}').estoque")
    # Itens da venda para a nota: soma bate com o total da venda (desconto no item + taxa de entrega rateada)
    soma = pg.evaluate("(()=>{ const v=tabela('vendas').porId('V1'); return [somar(itensDaVenda(v), liquidoNota), v.total]; })()")
    ok(soma[0] == soma[1], f'itens da venda batem com o total: {soma}')

    # ---- NF-e importando a venda pela tela ----
    pg.evaluate("location.hash='#notas-fiscais/notas'"); pg.wait_for_timeout(500)
    pg.click('#tb-nfe'); pg.wait_for_timeout(300)
    ok(pg.is_visible('#nfImpVenda'), 'botões de importar na NF-e')
    pg.click('#nfImpVenda'); pg.wait_for_timeout(300)
    pg.click('#fgOk'); pg.wait_for_timeout(400)
    ok(pg.input_value('[name=d_nome]') == 'LOJAO PARAIBA LTDA' and pg.input_value('[name=d_ibge]') == '2507507' and pg.input_value('[name=d_uf]') == 'PB', 'destinatário puxado do cadastro')
    ok(pg.is_disabled('#nfBaixar') and not pg.is_checked('#nfBaixar'), 'venda importada: baixar estoque travado e desmarcado')
    ok('67,48' in pg.inner_text('#nfTotal'), 'total da nota = total da venda: ' + pg.inner_text('#nfTotal'))
    antes = (est('P1'), est('P2'))
    pg.screenshot(path='/tmp/nfe_venda.png')
    pg.click('#nfOk'); pg.wait_for_timeout(1500)
    n1 = pg.evaluate("tabela('notasFiscais').todos().find(n=>n.vendaId==='V1')")
    ok(n1 and n1['status'] == 'autorizada', f"NF-e da venda autorizada: {n1 and n1['status']} {n1 and n1.get('motivo')}")
    ok((est('P1'), est('P2')) == antes, 'estoque NÃO baixou de novo (a venda já baixou)')
    ok(pg.evaluate("tabela('vendas').porId('V1').notaId") == n1['id'], 'venda ligada à NF-e')
    ok('vDesc=3.00' in n1['ini'] and 'vOutro=' in n1['ini'], 'INI com desconto e taxa de entrega no item')
    ok(n1['dest']['ibge'] == '2507507', 'destino guardado na nota (para o MDF-e)')
    # segunda nota da mesma venda: recusada
    e = pg.evaluate("emitirNota({modelo:55, itens:itensDaVenda(tabela('vendas').porId('V1')), dest:{}, pagamentos:[{forma:'DINHEIRO',valor:100}], vendaId:'V1'}).then(()=> '', e=>e.message)")
    ok('já tem nota' in e, 'não emite duas notas da mesma venda: ' + e[:80])
    e = pg.evaluate("emitirNota({modelo:55, itens:[], dest:{}, pagamentos:[], vendaId:'V1', baixarEstoque:true}).then(()=> '', e=>e.message)")
    ok('já baixou o estoque' in e, 'venda + baixar estoque é recusado: ' + e[:80])

    # ---- NF-e importando a pré-venda ----
    pg.click('#tb-nfe'); pg.wait_for_timeout(300); pg.click('#nfImpPre'); pg.wait_for_timeout(300); pg.click('#fgOk'); pg.wait_for_timeout(400)
    ok(pg.is_checked('#nfBaixar') and pg.is_checked('#nfLancar'), 'pré-venda: baixa estoque e registra venda marcados')
    e1 = est('P1'); nv = pg.evaluate("tabela('vendas').todos().length")
    pg.click('#nfOk'); pg.wait_for_timeout(1500)
    n2 = pg.evaluate("tabela('notasFiscais').todos().find(n=>n.prevendaId==='S1')")
    ok(n2 and n2['status'] == 'autorizada', 'NF-e da pré-venda autorizada')
    ok(est('P1') == e1 - 5, f'estoque baixou 5 uma vez: {e1} → {est("P1")}')
    ok(pg.evaluate("tabela('vendas').todos().length") == nv + 1 and pg.evaluate(f"tabela('vendas').porId('{n2['vendaGerada']}').canal") == 'nfe', 'venda registrada (canal NF-e)')
    ok(not pg.evaluate("tabela('vendasSalvas').porId('S1')"), 'pré-venda saiu da lista do caixa')
    pg.evaluate(f"aposAutorizar(tabela('notasFiscais').porId('{n2['id']}'))")
    ok(est('P1') == e1 - 5, 'rodar de novo não baixa duas vezes')

    # ---- MDF-e a partir das notas ----
    ok(pg.evaluate("percursoUF('CE','PB')") == [] and pg.evaluate("percursoUF('CE','SP')") in (['PE','BA','MG'], ['PI','BA','MG'], ['PE','BA','GO'], ['PI','BA','GO']), 'percurso: CE→PB direto; CE→SP ' + str(pg.evaluate("percursoUF('CE','SP')")))
    ok(pg.evaluate("percursoUF('RS','AM')")[0] == 'SC', 'percurso RS→AM começa por SC: ' + str(pg.evaluate("percursoUF('RS','AM')")))
    pre = pg.evaluate(f"mdfeDasNotas([tabela('notasFiscais').porId('{n1['id']}'), tabela('notasFiscais').porId('{n2['id']}')])")
    ok(pre['ufIni'] == 'CE' and pre['ufFim'] == 'PB' and pre['munCarga'] == '2304400' and pre['descargas'][0]['ibge'] == '2507507' and len(pre['descargas'][0]['chaves']) == 2, 'MDF-e: carga na loja, descarga em João Pessoa com as 2 NF-e')
    ok(pre['valorCarga'] == n1['total'] + n2['total'] and abs(pre['peso'] - (2*1.2 + 0.8 + 5*1.2)) < 0.001, f"valor e peso somados das notas: {pre['valorCarga']} / {pre['peso']}")
    pg.evaluate("tabela('mdfeVeiculos').salvar({id:'T1',tipo:'Tração',placa:'ABC1D23',uf:'CE',rntrc:'12345678',tara:8000,capacidade:0,tpRod:'03',tpCar:'00'}); tabela('mdfeVeiculos').salvar({id:'R1',tipo:'Reboque',placa:'CAR1A11',uf:'CE',tara:7000,capacidade:30000,tpCar:'02'}); tabela('mdfeVeiculos').salvar({id:'R2',tipo:'Reboque',placa:'CAR2B22',uf:'PB',tara:6000,capacidade:25000,tpCar:'05',terceiro:true,propNome:'TRANSP SILVA',propDoc:'45723174000110',propRntrc:'87654321',propUf:'PB',propTipo:'2'}); tabela('funcionarios').salvar({id:'F9',nome:'JOSE MOTORISTA',cpf:'52998224725',ativo:true}); tabela('funcionarios').salvar({id:'F8',nome:'PEDRO REVEZAMENTO',cpf:'11144477735',ativo:true}); tabela('funcionarios').salvar({id:'F7',nome:'ANTONIO TERCEIRO',cpf:'39053344705',ativo:true})")
    pg.evaluate("location.hash='#notas-fiscais/mdfe'"); pg.wait_for_timeout(500)
    pg.click('#mdNovo'); pg.wait_for_timeout(300)
    for c in pg.query_selector_all('#fgCampos input[type=checkbox]'): c.check()
    pg.click('#fgOk'); pg.wait_for_timeout(500)
    ok(pg.input_value('[name=ufFim]') == 'PB' and pg.input_value('[name=munCarga]') == '2304400', 'formulário do MDF-e já preenchido pelas notas')
    pg.screenshot(path='/tmp/mdfe_form.png')
    pg.select_option('[name=condutor]', 'JOSE MOTORISTA'); pg.select_option('[name=condutor2]', 'PEDRO REVEZAMENTO'); pg.select_option('[name=reb1]', 'R1'); pg.select_option('[name=reb2]', 'R2'); pg.click('#fgOk'); pg.wait_for_timeout(1500)
    m = pg.evaluate("tabela('mdfe').todos()[0]")
    ok(m and m['status'] == 'autorizado', f"MDF-e autorizado: {m and m['status']} {m and m.get('motivo')}")
    ok('[infMunDescarga001]' in m['ini'] and '[infNFe001002]' in m['ini'] and '[prodPred]' in m['ini'] and 'cMunDescarga=2507507' in m['ini'], 'INI do MDF-e com descarga, 2 NF-e e produto predominante')
    ok('tpRod=03' in m['ini'] and '[veicReboque001]' in m['ini'] and 'placa=CAR1A11' in m['ini'] and '[veicReboque002]' in m['ini'] and 'tpCar=05' in m['ini'] and '[veicReboque002.prop]' in m['ini'] and 'xNome=TRANSP SILVA' in m['ini'], 'cavalo mecânico com 2 carretas (uma de terceiro) no MDF-e')
    ok('[condutor002]' in m['ini'] and 'xNome=PEDRO REVEZAMENTO' in m['ini'], 'dois condutores no MDF-e (revezamento)')
    e = pg.evaluate(f"incluirCondutorMdfe(tabela('mdfe').porId('{m['id']}'), 'ANTONIO TERCEIRO', '39053344705').then(()=>'', e=>e.message)")
    ok(e == '' and pg.evaluate(f"tabela('mdfe').porId('{m['id']}').condutoresIncluidos[0].protocolo"), 'condutor incluído na viagem (evento 110114): ' + e)
    e = pg.evaluate(f"incluirCondutorMdfe(tabela('mdfe').porId('{m['id']}'), 'JOSE', '52998224725').then(()=>'', e=>e.message)")
    ok('já está' in e, 'não inclui o mesmo motorista duas vezes')
    h = pg.evaluate(f"damdfeHtml(tabela('mdfe').porId('{m['id']}'))")
    ok('DAMDFE' in h and 'CAR2B22' in h and 'ANTONIO TERCEIRO' in h and 'PEDRO REVEZAMENTO' in h and 'barras128' in h, 'DAMDFE com carretas, condutores e código de barras')
    h = pg.evaluate(f"danfeNfeHtml(tabela('notasFiscais').porId('{n1['id']}'))")
    ok('DANFE' in h and 'LOJAO PARAIBA LTDA' in h and 'COBERTOR MICROFIBRA' in h and 'HOMOLOGAÇÃO' in h and '67,48' in h, 'DANFE da NF-e com destinatário, itens e total')
    ok(len(pg.evaluate("notasLivresMdfe()")) == 0, 'notas já usadas não aparecem para outro MDF-e')
    sp = pg.evaluate("(()=>{ const n = tabela('notasFiscais').porId('%s'); return mdfeDasNotas([{...n, dest:{uf:'SP', ibge:'3550308', cidade:'Sao Paulo', cep:''}}]).percurso })()" % n1['id'])
    ok(len(sp) == 3, 'NF-e para SP: 3 estados no caminho ' + str(sp))
    # ---- pedidos da 2Kcloud processados na loja ----
    pg.evaluate("""()=>{ tabela('vendas').salvar({id:'V2',numero:502,data:new Date().toISOString(),status:'concluida',clienteNome:'LOJAO PARAIBA LTDA',clienteDoc:'45723174000110',total:2748,pagamentos:[{forma:'PIX',valor:2748}],itens:[{produtoId:'P2',codigo:'200',descricao:'TAPETE VINIL',qtd:1,preco:2748,desconto:0}]});
      tabela('solicitacoesFiscais').salvar({id:'sf1', tipo:'nfe', status:'pendente', por:'DONO', pedidoEm:new Date().toISOString(), dados:{origem:{tipo:'venda', id:'V2'}, natOp:'VENDA DE MERCADORIA'}}); }""")
    e2 = est('P2'); pg.evaluate("processarSolicitacoes()")
    sf = pg.evaluate("tabela('solicitacoesFiscais').porId('sf1')")
    ok(sf['status'] == 'emitida' and sf['numero'] and pg.evaluate("tabela('vendas').porId('V2').notaId") == sf['notaId'], 'pedido de NF-e da 2Kcloud emitido na loja: ' + str(sf.get('resultado')))
    ok(est('P2') == e2, 'pedido da venda não baixou estoque de novo')
    pg.evaluate(f"tabela('solicitacoesFiscais').salvar({{id:'sf2', tipo:'mdfe', status:'pendente', por:'DONO', pedidoEm:new Date().toISOString(), dados:{{notaIds:['{sf['notaId']}'], tracaoId:'T1', reboques:['R1'], condutores:[{{id:'F9'}}, {{id:'F8'}}]}}}})")
    pg.evaluate("processarSolicitacoes()")
    sf2 = pg.evaluate("tabela('solicitacoesFiscais').porId('sf2')")
    ok(sf2['status'] == 'emitida' and pg.evaluate(f"tabela('mdfe').porId('{sf2['mdfeId']}').condutores.length") == 2, 'pedido de MDF-e da 2Kcloud emitido com 2 motoristas: ' + str(sf2.get('resultado')))
    pg.evaluate("tabela('solicitacoesFiscais').salvar({id:'sf3', tipo:'nfe', status:'pendente', dados:{origem:{tipo:'venda', id:'NAO-EXISTE'}}})"); pg.evaluate("processarSolicitacoes()")
    ok(pg.evaluate("tabela('solicitacoesFiscais').porId('sf3').status") == 'erro' and 'não existe' in pg.evaluate("tabela('solicitacoesFiscais').porId('sf3').resultado"), 'pedido com erro volta com o motivo')
    # ---- recibo e extenso ----
    ok(pg.evaluate("CALC.extenso(674500)") == 'seis mil setecentos e quarenta e cinco reais', 'extenso: ' + pg.evaluate("CALC.extenso(674500)"))
    ok(pg.evaluate("CALC.extenso(6748)") == 'sessenta e sete reais e quarenta e oito centavos', 'extenso centavos')
    pg.evaluate("window.__imp=''; window.imprimirHtml = (c)=>{ window.__imp=c; }")
    pg.evaluate(f"imprimirReciboNota(tabela('notasFiscais').porId('{n1['id']}'))")
    ok(pg.is_visible('#dlgDoc[open]'), 'recibo abre na visualização, com escolha do modelo')
    pg.click('#docImp')
    ok('RECIBO' in pg.evaluate("window.__imp") and 'LOJAO PARAIBA LTDA' in pg.evaluate("window.__imp") and 'sessenta e sete reais e quarenta e oito centavos' in pg.evaluate("window.__imp"), 'recibo da NF-e com valor por extenso')
    b.close()
print('\nERROS:', erros if erros else 'nenhum')
