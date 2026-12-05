"""PDV: impressão configurável (sempre / perguntar / não imprimir), envio do comprovante ao cliente (WhatsApp, e-mail,
Telegram; PDF + XML quando fiscal), NF-e modelo 55 no caixa com cadastro completo do destinatário, Pesquisa de vendas.
Precisa do simulador do ACBr e da ponte:
  ACBR_PORTA=3459 node ponte-acbr/mock-acbr.js &  ACBR_PORTA=3459 PONTE_PORTA=3559 node ponte-acbr/ponte.js &
python3 testes/t_pdv_envio.py"""
import os, sys, json, base64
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
    pg.evaluate("""() => { localStorage.setItem('2kstore.cfg.fiscalPonte', JSON.stringify({url:'http://127.0.0.1:3559', serieNfe:'1', serieNfce:'1'}));
      armazem.gravar('2kstore.cfg.loja', {...cfgLer('loja'), razao:'MOTO HALL GARAGE E FOOD LTDA', fantasia:'Moto Hall', cnpj:'11222333000181', ie:'123456789', ibge:'2304400', uf:'CE', cidade:'Fortaleza', endereco:'Rua A', numero:'10', bairro:'Centro', cep:'60000000', telefone:'85999990000', regime:'Simples Nacional', csc:'123', idCsc:'1'});
      const t = tabela('tribEstadual').todos().find(x => x.codigo === '102') ?? tabela('tribEstadual').todos()[0], f = tabela('tribFederal').todos()[0];
      tabela('produtos').salvar({id:'P1', codigo:'20', descricao:'PIZZA CALABRESA G', precoVarejo:5990, custo:2000, ativo:true, estoque:50, ncm:'19059090', estadualId:t?.id, pisId:f?.id, cofinsId:f?.id, flags:{}, componentes:[]});
      tabela('produtos').salvar({id:'P2', codigo:'21', descricao:'REFRIGERANTE 2L', precoVarejo:1200, custo:600, ativo:true, estoque:50, ncm:'22021000', estadualId:t?.id, pisId:f?.id, cofinsId:f?.id, flags:{}, componentes:[]});
      tabela('caixas').salvar({id:'cx', data:new Date().toISOString(), caixa:'1', operador:'t', abertura:0, aberto:true});
      localStorage.setItem('2kstore.servico', JSON.stringify({url:'http://127.0.0.1:9', token:'t', estacao:'CX1', rotulo:'Caixa 1', modo:'', beep:false}));
      window.__env = []; window.svcChamar = async (c, o) => { __env.push({c, corpo:o?.corpo}); return {ok:true, enviados:Object.keys(o?.corpo?.canais || {}), naFila:[], semConfig:[]}; };
      window.__imp = []; const ic = imprimirCupom; window.imprimirCupom = (v, f) => { __imp.push('cupom'); return Promise.resolve(); };
      window.imprimirDanfeAcbr = async n => { __imp.push('danfe-' + n.modelo); }; }""")
    # ---- regras de impressão ----
    r = pg.evaluate("""async () => { const o = {}; for (const m of ['sempre', 'nao', 'tela']) { armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), imp_cupom:m}); o[m] = [await deveImprimirPdv('cupom', true), await deveImprimirPdv('cupom', false)]; }
      armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), imp_cupom:undefined}); o.padrao = [modoImpressaoPdv('cupom'), modoImpressaoPdv('nfce'), modoImpressaoPdv('nfe')]; return o; }""")
    ok(r['sempre'] == [True, True] and r['nao'] == [False, False] and r['tela'] == [True, False], 'sempre / não imprimir / pela caixinha do pagamento', r)
    ok(r['padrao'] == ['tela', 'tela', 'perguntar'], 'padrão: cupom e NFC-e como hoje; NF-e pergunta')
    pg.evaluate("abrirConfig('pdv')"); pg.wait_for_timeout(700)
    pg.evaluate("[...document.querySelectorAll('button, [role=tab], .aba, li')].find(b => b.textContent.trim() === 'Impressão e envio')?.click()"); pg.wait_for_timeout(300)
    t = pg.inner_text('body'); ok('Emissão fiscal neste caixa' in t and 'Cupom não fiscal 80 mm' in t and 'NF-e modelo 55' in t and 'enviar o comprovante ao cliente' in t, 'Configurações do PDV › Impressão e envio')
    pg.screenshot(path='/tmp/envio-config.png')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200); pg.evaluate("location.hash = '#inicio'"); pg.wait_for_timeout(300)
    # ---- venda F6: não imprime, pergunta o envio ----
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), imp_cupom:'nao', enviarCliente:'perguntar'}); abrirPdv()"); pg.wait_for_timeout(600)
    pg.evaluate("pdv.caixa = tabela('caixas').porId('cx'); adicionarItemPdv(porIdProduto('P1'), 1); adicionarItemPdv(porIdProduto('P2'), 2); pdv.venda.cliente = {doc:'', nome:'JOÃO DA SILVA'}"); pg.wait_for_timeout(200)
    pg.evaluate("void finalizarPdv(false)"); pg.wait_for_timeout(500)
    ok(pg.evaluate("document.querySelector('#pgImp').closest('label').hidden"), 'com "não imprimir", a caixinha Imprimir some do pagamento')
    pg.evaluate("[...document.querySelectorAll('#pgFormas button')].find(b => /DINHEIRO/.test(b.textContent)).click()"); pg.wait_for_timeout(300)
    pg.evaluate("document.querySelector('#pgOk').click()"); pg.wait_for_timeout(900)
    t = pg.inner_text('dialog.pdv-dlg[open]') if pg.query_selector('dialog.pdv-dlg[open]') else ''
    ok('Enviar o comprovante ao cliente?' in t, 'ao finalizar, pergunta se envia o comprovante')
    ok(pg.evaluate("__imp.length") == 0, 'não imprimiu o cupom (economia de papel)')
    pg.select_option('dialog.pdv-dlg[open] [name=canal]', 'whatsapp'); pg.fill('dialog.pdv-dlg[open] [name=destino]', '(85) 98888-7777')
    pg.evaluate("document.querySelector('dialog.pdv-dlg[open] details').open = true"); pg.screenshot(path='/tmp/envio-pergunta.png')
    pg.click('dialog.pdv-dlg[open] .rodape button:not([data-x])'); pg.wait_for_timeout(1200)
    e = pg.evaluate("__env.slice(-1)[0]?.corpo")
    ok(e and e['numeros'] == ['5585988887777'] and e['canais'] == {'whatsapp': True}, 'WhatsApp do cliente com DDI 55', e and e['numeros'])
    ok(e and len(e['anexos']) == 1 and base64.b64decode(e['anexos'][0]['base64'])[:4] == b'%PDF', 'venda sem nota: vai o PDF do comprovante (sem XML)')
    tx = (e['texto'] if e else '').replace('\xa0', ' '); print(tx)
    ok('MOTO HALL GARAGE E FOOD LTDA' in tx and '11.222.333/0001-81' in tx and 'PIZZA CALABRESA G' in tx and 'R$ 83,90' in tx and 'não tem valor fiscal' in tx, 'texto: empresa, razão social, CNPJ, o que comprou e o total')
    if e: open('/tmp/envio-comprovante.pdf', 'wb').write(base64.b64decode(e['anexos'][0]['base64']))
    v1 = pg.evaluate("tabela('vendas').todos().slice(-1)[0]")
    ok(len(v1.get('envios') or []) == 1 and v1['envios'][0]['canal'] == 'whatsapp', 'o envio fica registrado na venda')
    # ---- NF-e modelo 55 no caixa ----
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), imp_cupom:'sempre', imp_nfe:'sempre', enviarCliente:'perguntar'})")
    pg.evaluate("adicionarItemPdv(porIdProduto('P1'), 2)"); pg.wait_for_timeout(200)
    pg.evaluate("void finalizarNfePdv()"); pg.wait_for_timeout(500)
    ok('Destinatário da NF-e' in pg.inner_text('dialog.pdv-dlg[open]'), 'F12 › 56 abre o cadastro do destinatário')
    pg.fill('dialog.pdv-dlg[open] [name=documento]', '11444777000161'); pg.fill('dialog.pdv-dlg[open] [name=nome]', 'CLIENTE PJ LTDA')
    pg.click('dialog.pdv-dlg[open] .rodape button:not([data-x])'); pg.wait_for_timeout(300)
    er = pg.inner_text('dialog.pdv-dlg[open] .erro'); print(er)
    ok('inscrição estadual' in er and 'CEP' in er and 'código IBGE' in er, 'CNPJ sem IE e sem endereço: não deixa seguir')
    for k, v in {'ie': '061234567', 'cep': '60110-000', 'logradouro': 'Av. Santos Dumont', 'numero': '1500', 'bairro': 'Aldeota', 'cidade': 'Fortaleza', 'uf': 'ce', 'ibge': '2304400', 'email': 'compras@clientepj.com.br'}.items():
        pg.fill(f'dialog.pdv-dlg[open] [name={k}]', v)
    pg.screenshot(path='/tmp/envio-nfe-destinatario.png')
    pg.click('dialog.pdv-dlg[open] .rodape button:not([data-x])'); pg.wait_for_timeout(600)
    pg.evaluate("[...document.querySelectorAll('#pgFormas button')].find(b => /DINHEIRO/.test(b.textContent)).click()"); pg.wait_for_timeout(300)
    pg.evaluate("document.querySelector('#pgOk').click()"); pg.wait_for_timeout(3000)
    print("MSG", pg.evaluate("document.querySelector(\"#pdvMsg, .pdv-msg\")?.innerText"), pg.inner_text("dialog.pdv-dlg[open]")[:300] if pg.query_selector("dialog.pdv-dlg[open]") else "")
    n = pg.evaluate("tabela('notasFiscais').todos().filter(n => n.modelo === 55).slice(-1)[0]")
    ok(n and n['status'] == 'autorizada' and n['destinatario'] == 'CLIENTE PJ LTDA' and n['total'] == 11980, 'NF-e modelo 55 autorizada direto do caixa', n and (n['status'], n.get('motivo')))
    ok(n and 'IE=061234567' in n.get('ini', '') and 'indIEDest=1' in n.get('ini', '') and 'cMun=2304400' in n.get('ini', ''), 'destinatário completo na nota (IE, município)')
    v2 = pg.evaluate("tabela('vendas').todos().slice(-1)[0]")
    ok(n and v2.get('notaId') == n['id'] and v2.get('fiscal') == 'autorizada', 'venda ligada à NF-e')
    ok(pg.evaluate("tabela('pessoas').todos().some(p => p.documento === '11444777000161' && p.ie === '061234567' && p.ibge === '2304400' && p.cliente)"), 'cliente gravado no cadastro com IE e endereço')
    ok('danfe-55' in pg.evaluate("__imp"), 'imprimiu o DANFE (NF-e em "sempre")')
    t = pg.inner_text('dialog.pdv-dlg[open]') if pg.query_selector('dialog.pdv-dlg[open]') else ''
    ok('Enviar o comprovante' in t and pg.input_value('dialog.pdv-dlg[open] [name=destino]') in ('', '85999990000'), 'pergunta o envio depois da NF-e')
    pg.select_option('dialog.pdv-dlg[open] [name=canal]', 'email'); pg.wait_for_timeout(100)
    ok(pg.input_value('dialog.pdv-dlg[open] [name=destino]') == 'compras@clientepj.com.br', 'e-mail do cadastro já vem preenchido')
    pg.click('dialog.pdv-dlg[open] .rodape button:not([data-x])'); pg.wait_for_timeout(2500)
    e = pg.evaluate("__env.slice(-1)[0]?.corpo"); nomes = [a['nome'] for a in (e or {}).get('anexos', [])]; print(nomes)
    ok(e and e['para'] == ['compras@clientepj.com.br'] and any(x.endswith('.pdf') for x in nomes) and any(x.endswith('-nfe.xml') for x in nomes), 'envio fiscal: PDF do DANFE + XML anexado')
    ok(e and base64.b64decode([a for a in e['anexos'] if a['nome'].endswith('.pdf')][0]['base64']).startswith(b'%PDF') and b'DANFE simulado' in base64.b64decode([a for a in e['anexos'] if a['nome'].endswith('.pdf')][0]['base64']), 'o PDF é o DANFE gerado pelo ACBr (ponte › pdf)')
    ok(e and b'<NFe>' in base64.b64decode([a for a in e['anexos'] if a['nome'].endswith('.xml')][0]['base64']), 'o XML anexado é o da nota')
    ok(e and 'NF-e nº' in e['texto'] and 'Chave de acesso' in e['texto'] and 'XML é o documento fiscal oficial' in e['texto'], 'texto explica a nota, a chave e o XML')
    # ---- Pesquisa de vendas: reimprimir, enviar, DANFE, NF-e ----
    pg.evaluate("void pesquisaVendasPdv()"); pg.wait_for_timeout(600)
    t = pg.inner_text('dialog.pdv-dlg[open]')
    ok('Enviar' in t and 'DANFE' in t and 'NF-e' in t and 'Reimprimir' in t, 'Pesquisa de vendas com Reimprimir, Enviar, DANFE e NF-e')
    pg.screenshot(path='/tmp/envio-pesquisa.png')
    pg.evaluate("[...document.querySelectorAll('dialog.pdv-dlg[open] [data-danfe]')].slice(-1)[0].click()"); pg.wait_for_timeout(400)
    ok(pg.evaluate("__imp.filter(x => x === 'danfe-55').length") == 2, 'reimpressão do DANFE pela pesquisa')
    for dd in pg.query_selector_all('dialog.pdv-dlg[open]'): pg.evaluate("d => { d.close(); d.remove(); }", dd)
    # NF-e de venda já com NF-e: recusa
    r = pg.evaluate("emitirNfeDaVendaPdv(tabela('vendas').todos().slice(-1)[0]).then(() => 'ok', e => e.message)")
    ok('já tem a NF-e' in r, 'não emite duas notas para a mesma venda', r)
    # ---- modo fiscal do caixa ----
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), modoFiscal:'naoFiscal', enviarCliente:'nao'})")
    pg.evaluate("adicionarItemPdv(porIdProduto('P2'), 1)"); pg.wait_for_timeout(200)
    pg.evaluate("void finalizarPdv(true)"); pg.wait_for_timeout(400)
    ok(not pg.query_selector('dialog.pdv-dlg[open]') and 'só para venda não fiscal' in pg.inner_text('#pdvMsg').lower(), 'caixa só não fiscal: F7 não emite nada')
    pg.evaluate("void finalizarPdv(false)"); pg.wait_for_timeout(400)
    pg.evaluate("[...document.querySelectorAll('#pgFormas button')].find(b => /DINHEIRO/.test(b.textContent)).click()"); pg.wait_for_timeout(200); pg.evaluate("document.querySelector('#pgOk').click()"); pg.wait_for_timeout(800)
    vnf = pg.evaluate("tabela('vendas').todos().slice(-1)[0]"); antes = pg.evaluate("tabela('notasFiscais').todos().length")
    ok(vnf['fiscal'] == 'nao' and not vnf.get('notaId'), 'F6: venda só de conferência, nada vai à SEFAZ')
    # cliente pediu a nota depois: F12 › 57 mostra a venda e transforma em NFC-e
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), modoFiscal:'operador'})")
    pg.evaluate("void transformarVendaPdv(tabela('vendas').todos().slice(-1)[0])"); pg.wait_for_timeout(500)
    t = pg.inner_text('dialog.pdv-dlg[open]'); ok('REFRIGERANTE 2L' in t and 'Emitir NFC-e' in t and 'Emitir NF-e' in t, 'F12 › 57: confere a venda na tela e escolhe NFC-e ou NF-e')
    pg.screenshot(path='/tmp/envio-transformar.png')
    pg.click('dialog.pdv-dlg[open] [data-q=nfce]'); pg.wait_for_timeout(2500)
    v3 = pg.evaluate("tabela('vendas').porId(%r)" % vnf['id']); n3 = pg.evaluate("tabela('notasFiscais').porId(%r)" % v3.get('notaId', ''))
    ok(n3 and n3['modelo'] == 65 and n3['status'] == 'autorizada' and v3['fiscal'] == 'autorizada', 'venda de conferência virou NFC-e autorizada')
    for dd in pg.query_selector_all('dialog.pdv-dlg[open]'): pg.evaluate("d => { d.close(); d.remove(); }", dd)
    # caixa só fiscal: a tecla da venda não fiscal some
    pg.evaluate("armazem.gravar('2kstore.cfg.pdv', {...cfgLer('pdv'), modoFiscal:'fiscal'}); desenharBotoesPdv()")
    ks = pg.evaluate("[...document.querySelectorAll('#pdvBotoes [data-k]')].map(b => b.dataset.k)")
    ok('F6' not in ks and 'F7' in ks, 'caixa só fiscal: F6 (não fiscal) oculto, aparece F7 · Finalizar NFC-e', ks)
    pg.screenshot(path='/tmp/envio-botoes-fiscal.png')
    pg.evaluate("adicionarItemPdv(porIdProduto('P2'), 1)"); pg.wait_for_timeout(200)
    pg.keyboard.press('F6'); pg.wait_for_timeout(500)
    pg.evaluate("[...document.querySelectorAll('#pgFormas button')].find(b => /DINHEIRO/.test(b.textContent)).click()"); pg.wait_for_timeout(200); pg.evaluate("document.querySelector('#pgOk').click()"); pg.wait_for_timeout(2500)
    v4 = pg.evaluate("tabela('vendas').todos().slice(-1)[0]")
    ok(v4['fiscal'] == 'autorizada', 'caixa só fiscal: até o F6 emite a NFC-e (nunca sai venda não fiscal)', v4['fiscal'])
    for dd in pg.query_selector_all('dialog.pdv-dlg[open]'): pg.evaluate("d => { d.close(); d.remove(); }", dd)
    print('erros', erros); b.close()
sys.exit(1 if falhas or erros else 0)
