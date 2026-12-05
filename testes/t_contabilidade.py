"""Pacote fiscal do mês para a contabilidade (XML organizados + relatório), envio manual e automático; CPF/CNPJ e nome na NFC-e
(perguntar só se configurado). python3 testes/t_contabilidade.py"""
import os, sys, io, json, base64, zipfile
from playwright.sync_api import sync_playwright
RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
falhas = []; erros = []
def ok(c, t, x=''):
    print(('OK   ' if c else 'FALHA'), t, x, flush=True)
    if not c: falhas.append(t)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1280, 'height': 900}, accept_downloads=True)
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.goto('file://' + RAIZ + '/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("localStorage.clear(); armazem._mem.clear(); indexedDB.deleteDatabase('2kstore-dados')"); pg.wait_for_timeout(300)
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1200)
    pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()"); pg.wait_for_timeout(300)
    mes = pg.evaluate("mesAnterior()"); outro = pg.evaluate("mesAnterior(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 15))")
    pg.evaluate("""([m, o]) => { const d = dia => `${m}-${dia}T15:00:00.000Z`, x = (ch, tag) => `<?xml version="1.0"?><${tag}><chave>${ch}</chave></${tag}>`;
      armazem.gravar('2kstore.cfg.loja', {...cfgLer('loja'), nome:'MOTO HALL', razao:'MOTO HALL GARAGE E FOOD LTDA', cnpj:'07546043000130'});
      const N = tabela('notasFiscais'), ch = n => '2326' + String(n).padStart(40, '0');
      N.salvar({id:'n1', modelo:65, serie:1, numero:101, status:'autorizada', emissao:d('03'), chave:ch(1), total:5000, xml:x(ch(1), 'nfeProc')});
      N.salvar({id:'n2', modelo:65, serie:1, numero:102, status:'cancelada', emissao:d('04'), chave:ch(2), total:3000, xml:x(ch(2), 'nfeProc'), xmlCancelamento:x(ch(2), 'procEventoNFe')});
      N.salvar({id:'n3', modelo:55, serie:1, numero:7, status:'autorizada', emissao:d('10'), chave:ch(3), total:120000, destinatario:'CLIENTE PJ', xml:x(ch(3), 'nfeProc')});
      N.salvar({id:'n4', modelo:65, serie:1, numero:90, status:'autorizada', emissao:d('02'), chave:ch(4), total:1500});
      N.salvar({id:'n5', modelo:65, serie:1, numero:200, status:'autorizada', emissao:`${o}-05T15:00:00.000Z`, chave:ch(5), total:999, xml:x(ch(5), 'nfeProc')});
      N.salvar({id:'n6', modelo:65, serie:1, numero:103, status:'rejeitada', emissao:d('05'), chave:'', total:700});
      tabela('notasEntrada').salvar({chave:ch(6), fornecedor:'NORSA REFRIGERANTES', numero:555, serie:1, emissao:`${m}-08`, total:45000, xml:x(ch(6), 'nfeProc'), importadaEm:d('09')});
      tabela('mdfe').salvar({numero:3, serie:1, status:'autorizado', chave:ch(7), xml:x(ch(7), 'mdfeProc'), emitidoEm:d('12')});
      const V = tabela('vendas');
      V.salvar({numero:1, data:d('03'), status:'concluida', total:5000, fiscal:'autorizada', notaId:'n1', pagamentos:[{forma:'PIX', valor:5000}]});
      V.salvar({numero:2, data:d('06'), status:'concluida', total:2000, pagamentos:[{forma:'DINHEIRO', valor:2000}]});
      V.salvar({numero:3, data:d('07'), status:'concluida', total:3500, pagamentos:[{forma:'DINHEIRO', valor:1500}, {forma:'CARTAO DE DEBITO', valor:2000}]});
      V.salvar({numero:4, data:d('07'), status:'cancelada', total:9999, pagamentos:[{forma:'PIX', valor:9999}]});
      V.salvar({numero:5, data:`${o}-07T15:00:00.000Z`, status:'concluida', total:8888, pagamentos:[{forma:'PIX', valor:8888}]}); }""", [mes, outro])
    d = pg.evaluate("(m => { const d = dadosContabilidade(m); return {nfce:d.nfce.length, nfe:d.nfe.length, ent:d.entradas.length, mdfe:d.mdfes.length, vendas:d.vendas.length, nf:d.naoFiscais.length, tot:d.totalVendas, formas:d.formas} })(%r)" % mes); print(d)
    ok(d['nfce'] == 3 and d['nfe'] == 1 and d['ent'] == 1 and d['mdfe'] == 1, 'documentos do mês certo (rejeitada e mês anterior ficam de fora)')
    ok(d['vendas'] == 3 and d['nf'] == 2 and d['tot'] == 10500, 'vendas do mês: 1 com NFC-e, 2 sem nota, total R$ 105,00 (cancelada fora)')
    ok({f['forma']: f['total'] for f in d['formas']} == {'PIX': 5000, 'DINHEIRO': 3500, 'CARTAO DE DEBITO': 2000}, 'total por forma de pagamento')
    b64 = pg.evaluate("(async m => { const p = await pacoteContabilidade(m); return {z:await blobBase64(p.zip), nome:p.nome, falt:p.faltando} })(%r)" % mes)
    z = zipfile.ZipFile(io.BytesIO(base64.b64decode(b64['z']))); nomes = sorted(z.namelist()); print(b64['nome']); print('\n'.join(nomes))
    raiz = 'MOTO HALL GARAGE E FOOD LTDA - 07546043000130 - ' + mes
    ok(z.testzip() is None, 'zip íntegro (CRC confere)')
    ok(b64['nome'] == raiz + '.zip' and all(n.startswith(raiz + '/') for n in nomes), 'pacote com o nome da loja, CNPJ e mês')
    esperado = {'NFC-e/Autorizadas/2326' + '0' * 39 + '1-nfce.xml', 'NFC-e/Canceladas/2326' + '0' * 39 + '2-nfce.xml', 'NFC-e/Canceladas/2326' + '0' * 39 + '2-cancelamento.xml', 'NF-e/Autorizadas/2326' + '0' * 39 + '3-nfe.xml', 'NF-e de entrada/2326' + '0' * 39 + '6-nfe.xml', 'MDF-e/2326' + '0' * 39 + '7-mdfe.xml'}
    ok(esperado <= {n[len(raiz) + 1:] for n in nomes}, 'XML separados: NFC-e autorizadas e canceladas (com o evento), NF-e, entrada e MDF-e')
    ok(b'procEventoNFe' in z.read(raiz + '/NFC-e/Canceladas/2326' + '0' * 39 + '2-cancelamento.xml'), 'XML do cancelamento é o do evento')
    ok(any(n.endswith('.pdf') for n in nomes) and any(n.endswith('.xlsx') for n in nomes) and z.read([n for n in nomes if 'Relatorio do mes' in n and n.endswith('.pdf')][0])[:4] == b'%PDF', 'relatórios em PDF e planilha')
    ok(any('LEIA-ME' in n for n in nomes) and 'NFC-e/Autorizadas: 90' in z.read([n for n in nomes if 'LEIA-ME' in n][0]).decode(), 'LEIA-ME lista a NFC-e antiga sem XML')
    pdf = z.read([n for n in nomes if 'Relatorio do mes' in n and n.endswith('.pdf')][0]); open('/tmp/contab-relatorio.pdf', 'wb').write(pdf)
    open('/tmp/contab-docs.pdf', 'wb').write(z.read([n for n in nomes if 'Documentos emitidos' in n and n.endswith('.pdf')][0])); open('/tmp/contab-pacote.zip', 'wb').write(base64.b64decode(b64['z']))
    # envio (serviço simulado)
    pg.evaluate("""() => { localStorage.setItem('2kstore.servico', JSON.stringify({url:'http://127.0.0.1:9', token:'t', estacao:'RET', rotulo:'Retaguarda', modo:'', beep:false}));
      window.__env = []; window.svcChamar = async (c, o) => { __env.push({c, corpo:o?.corpo}); return {ok:true, enviados:['email'], naFila:[], semConfig:[]}; };
      armazem.gravar('2kstore.cfg.contabilidade', {ativo:true, dia:1, email:'contador@escritorio.com.br', whatsapp:'(85) 99999-0000'}); }""")
    pg.evaluate("verificarEnvioContabil()"); pg.wait_for_timeout(2500)
    env = pg.evaluate("__env.map(e => ({c:e.c, para:e.corpo?.para, numeros:e.corpo?.numeros, anexo:e.corpo?.anexos?.[0]?.nome, titulo:e.corpo?.titulo, canais:e.corpo?.canais, texto:e.corpo?.texto}))"); print(json.dumps(env, ensure_ascii=False)[:600])
    ok(len(env) == 1 and env[0]['c'] == '/avisos/documento' and env[0]['para'] == ['contador@escritorio.com.br'] and env[0]['numeros'] == ['85999990000'] and env[0]['anexo'].endswith('.zip'), 'envio automático: pacote para o e-mail e o WhatsApp do contador')
    ok('Total geral de vendas: R$' in env[0]['texto'] and 'NFC-e: 2 autorizada(s)' in env[0]['texto'], 'mensagem com o resumo do mês')
    pg.evaluate("verificarEnvioContabil()"); pg.wait_for_timeout(1500)
    ok(pg.evaluate("__env.length") == 1 and pg.evaluate("tabEnvioContab().porId(%r).status" % mes) == 'enviado', 'manda uma vez só por mês')
    pg.evaluate("location.hash='#notas-fiscais/contabilidade'"); pg.wait_for_timeout(600)
    t = pg.inner_text('body'); ok('Enviar sozinho todo mês' in t and 'enviado' in t, 'tela com configuração e histórico de envios')
    pg.screenshot(path='/tmp/contab-tela.png', full_page=True)
    # CPF/CNPJ na NFC-e
    pg.evaluate("""() => { window.__dest = null; window.emitirNota = async o => { __dest = o.dest; return {id:'nx', status:'autorizada', numero:1, protocolo:'1'}; };
      const v = tabela('vendas').salvar({numero:99, data:new Date().toISOString(), status:'concluida', total:1000, clienteNome:'JOÃO DA SILVA', clienteDoc:'52998224725', itens:[], pagamentos:[{forma:'PIX', valor:1000}]});
      return emitirNfceDeVenda(v, '52998224725'); }""")
    ok(pg.evaluate("__dest") == {'documento': '52998224725', 'nome': 'JOÃO DA SILVA'}, 'NFC-e leva o CPF e o nome do cliente')
    pg.evaluate("tabela('caixas').salvar({id:'cx', data:new Date().toISOString(), caixa:'1', operador:'t', abertura:0, aberto:true}); abrirPdv()"); pg.wait_for_timeout(500)
    pg.evaluate("""() => { pdv.caixa = tabela('caixas').porId('cx'); tabela('produtos').salvar({id:'P1', codigo:'1', descricao:'AGUA', precoVarejo:300, ativo:true, estoque:9, flags:{}});
      pdv.venda.itens = [{uid:'a', produtoId:'P1', codigo:'1', descricao:'AGUA', qtd:1, preco:300, desconto:0}]; desenharPdv(); }""")
    pg.evaluate("setTimeout(() => finalizarPdv(true).catch(() => {}), 0)"); pg.wait_for_selector('dialog.pdv-dlg[open]'); pg.click('dialog.pdv-dlg[open] button[type=submit], dialog.pdv-dlg[open] .rodape button:not([data-x])'); pg.wait_for_timeout(500)
    t1 = pg.inner_text('dialog.pdv-dlg[open]') if pg.query_selector('dialog.pdv-dlg[open]') else ''
    ok('CPF/CNPJ na nota' not in t1, 'sem a opção: não pergunta o CPF (só pelo F4)')
    for dd in pg.query_selector_all('dialog.pdv-dlg[open]'): pg.evaluate("d => { d.close(); d.remove(); }", dd)
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), perguntarCpf:true})")
    pg.evaluate("setTimeout(() => finalizarPdv(true).catch(() => {}), 0)"); pg.wait_for_selector('dialog.pdv-dlg[open]'); pg.click('dialog.pdv-dlg[open] .rodape button:not([data-x])'); pg.wait_for_timeout(500)
    t2 = pg.inner_text('dialog.pdv-dlg[open]'); print(t2[:120].replace('\n', ' / '))
    ok('CPF/CNPJ NA NOTA' in t2.upper(), 'com a opção: pergunta o CPF/CNPJ ao emitir a NFC-e')
    pg.fill('dialog.pdv-dlg[open] [name=doc]', '52998224725'); pg.fill('dialog.pdv-dlg[open] [name=nome]', 'MARIA'); pg.screenshot(path='/tmp/contab-cpf.png')
    pg.click('dialog.pdv-dlg[open] .rodape button:not([data-x])'); pg.wait_for_timeout(400)
    ok(pg.evaluate("pdv.venda.cliente") == {'doc': '52998224725', 'nome': 'MARIA'}, 'CPF e nome entram na venda (vão para a NFC-e)')
    for dd in pg.query_selector_all('dialog.pdv-dlg[open]'): pg.evaluate("d => { d.close(); d.remove(); }", dd)
    print('erros', erros); b.close()
sys.exit(1 if falhas or erros else 0)
