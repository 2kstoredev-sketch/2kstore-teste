"""Couvert artístico na conta, relatórios de taxa de serviço/couvert na retaguarda e a conferência impressa do fechamento de caixa
(modelos e seções escolhidos em Configurações › Modelos de documentos). python3 testes/t_fechamento.py /caminho/2kstore [pasta-prints]"""
import sys
from playwright.sync_api import sync_playwright
RAIZ = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/2kstore'
SAIDA = sys.argv[2] if len(sys.argv) > 2 else None
erros = []
def ok(c, t):
    print(('OK   ' if c else 'FALHA'), t, flush=True)
    if not c: erros.append(t)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width':1280, 'height':900})
    pg.on('pageerror', lambda e: erros.append('pageerror: ' + str(e)))
    pg.goto(f'file://{RAIZ}/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1500); pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()"); pg.wait_for_timeout(300)
    pg.evaluate("""()=>{ tabela('produtos').salvar({id:'P1', codigo:'1', descricao:'PICANHA NA CHAPA', precoVarejo:8990, custo:3000, ativo:true, estoque:10, flags:{}, componentes:[]});
      tabela('produtos').salvar({id:'P2', codigo:'2', descricao:'REFRIGERANTE LATA', precoVarejo:700, custo:300, ativo:true, estoque:50, flags:{}, componentes:[]});
      armazem.gravar('2kstore.cfg.mesa', {couvert:true, couvertMasc:15, couvertFem:10, taxaServico:true, taxaPct:10});
      window.liberar = async () => 'Gerente'; window.__resp = {h:'2', m:'1', mo:''}; window.janelaPdv = async o => ({...__resp});
      window.__impressos = []; window.imprimirHtml = (h, t) => { __impressos.push({h, t}); return Promise.resolve(); }; }""")
    # Couvert na conta
    pg.evaluate("""()=>{ const c = garantirContaSalao('mesa', '3'); lancarItemSalao(c, porIdProduto('P1'), 1, '', 'CARLOS'); lancarItemSalao(c, porIdProduto('P2'), 2, '', 'CARLOS'); }""")
    pg.evaluate("couvertSalao(contaSalao('mesa','3'))"); pg.wait_for_timeout(100)
    c = pg.evaluate("contaSalao('mesa','3')")
    ok(c['couvert'] == {'h':2, 'm':1, 'valor':4000} and c['total'] == 10390 + 1039 + 4000, 'couvert: 2 homens × R$ 15 + 1 mulher × R$ 10 = R$ 40,00 somado ao total')
    pg.evaluate("window.__resp = {h:'1', m:'1', mo:''}; couvertSalao(contaSalao('mesa','3'))"); pg.wait_for_timeout(100)
    ok(pg.evaluate("contaSalao('mesa','3').couvert.valor") == 4000, 'diminuir o couvert sem motivo não deixa')
    pg.evaluate("window.__resp = {h:'1', m:'1', mo:'Um saiu antes do show'}; couvertSalao(contaSalao('mesa','3'))"); pg.wait_for_timeout(100)
    ok(pg.evaluate("contaSalao('mesa','3').couvert.valor") == 2500 and pg.evaluate("tabela('auditoria').todos().some(a => a.acao.startsWith('Couvert retirado') && a.detalhe.includes('Um saiu antes'))"), 'diminuir com motivo e permissão fica na auditoria')
    # Fecha no caixa e grava
    pg.evaluate("abrirPdv(); pdv.caixa = tabela('caixas').salvar({data:new Date().toISOString(), caixa:caixaNumero(), operador:'MARIA', abertura:20000, aberto:true})")
    pg.evaluate("fecharContaNoCaixa(contaSalao('mesa','3'))"); pg.wait_for_timeout(300)
    ok(pg.evaluate("totalPdv()") == 10390 + 1039 + 2500 and 'COUVERT' in pg.inner_text('#pdvExtra').upper(), 'caixa: total com serviço e couvert')
    v = pg.evaluate("""()=>{ const f = formasAtivas().find(x => /dinheiro/i.test(x.tipo)) || formasAtivas()[0]; return gravarVendaPdv({lanc:[{forma:f, recebido:totalPdv(), parcelas:1}], troco:0}, false); }""")
    ok(v['couvert']['valor'] == 2500 and v['canal'] == 'mesa' and v['mesa'] == 'Mesa 3' and v['garcom'] == 'CARLOS', 'venda gravada com couvert, canal Mesa, mesa e garçom')
    cup = pg.evaluate(f"cupomVenda(tabela('vendas').porId('{v['id']}'))")
    ok('Taxa de serviço (10%)' in cup and 'Couvert artístico (2p)' in cup, 'cupom com taxa de serviço e couvert, cada um na sua linha')
    pg.evaluate("""()=>{ pdv.venda = novaVendaPdv(); const f = formasAtivas()[0]; pdv.venda.itens = [{uid:'x', produtoId:'P2', codigo:'2', descricao:'REFRIGERANTE LATA', qtd:3, preco:700, desconto:0}];
      const v2 = gravarVendaPdv({lanc:[{forma:f, recebido:2100, parcelas:1}], troco:0}, false); anularVendaGravada(v2, 'Cliente desistiu'); pdv.venda = novaVendaPdv(); }""")
    # Relatórios na retaguarda
    r = pg.evaluate("relatoriosGestao.find(x => x.id === 'taxa-servico-garcom').gerar()")
    ok(r['linhas'] and r['linhas'][0][0] == 'CARLOS' and r['linhas'][0][3] == 1039 and r['linhas'][0][6] == 2500, 'relatório por garçom: taxa e couvert do CARLOS')
    r = pg.evaluate("relatoriosGestao.find(x => x.id === 'taxa-servico-contas').gerar()")
    ok(len(r['linhas']) == 1 and r['linhas'][0][2] == 'Mesa 3', 'relatório por conta')
    r = pg.evaluate("relatoriosGestao.find(x => x.id === 'taxa-servico-retiradas').gerar()")
    ok(len(r['linhas']) == 1 and 'Gerente' in r['linhas'][0], 'relatório de retiradas com quem autorizou')
    # Fechamento de caixa
    pg.evaluate("armazem.gravar('2kstore.cfg.documentos', {...cfgLer('documentos'), fechImprimir:'auto', fechamento:'padrao'})")
    pg.evaluate("tabela('caixas').salvar({id:pdv.caixa.id, declarado:{DINHEIRO:20000}, fechadoEm:new Date().toISOString(), fechadoPor:'MARIA'})")
    d = pg.evaluate("dadosFechamentoCaixa(tabela('caixas').porId(pdv.caixa.id))")
    ok(d['resumo']['acrescimos'][0]['valor'] == 1039 and d['resumo']['acrescimos'][1]['valor'] == 2500 and d['garcons'][0]['nome'] == 'CARLOS' and len(d['cancelamentos']['vendas']) == 1, 'dados do fechamento: serviço, couvert, garçom e cancelamento')
    pg.evaluate("imprimirFechamentoCaixa(tabela('caixas').porId(pdv.caixa.id), true)"); pg.wait_for_timeout(100)
    h = pg.evaluate("__impressos.at(-1).h")
    ok('FECHAMENTO DE CAIXA' in h and 'TAXA DE SERVIÇO E COUVERT' in h and 'CANCELAMENTOS' in h and 'PRODUTOS VENDIDOS' not in h, 'imprime ao fechar com as seções de fábrica (produtos desligado)')
    pg.evaluate("armazem.gravar('2kstore.cfg.documentos', {...cfgLer('documentos'), fechImprimir:'nao'}); __impressos = []; imprimirFechamentoCaixa(tabela('caixas').porId(pdv.caixa.id), true)"); pg.wait_for_timeout(100)
    ok(pg.evaluate("__impressos.length") == 0, '"Não imprimir" respeitado no fechamento')
    pg.evaluate("armazem.gravar('2kstore.cfg.documentos', {...cfgLer('documentos'), fechImprimir:'auto', fechCopias:2, fechSecoes:{produtos:true, servico:false}}); imprimirFechamentoCaixa(tabela('caixas').porId(pdv.caixa.id), true)"); pg.wait_for_timeout(100)
    h = pg.evaluate("__impressos.at(-1).h")
    ok('PRODUTOS VENDIDOS' in h and 'TAXA DE SERVIÇO E COUVERT' not in h and h.count('FECHAMENTO DE CAIXA') == 2, 'seções marcadas pelo cliente e 2 vias')
    for m in ['simples', 'kstore', 'totalizador', 'varejo', 'restaurante', 'padrao', 'blocos', 'grande', 'completo', 'a4kinfor', 'a4']:
        ok('FECHAMENTO DE CAIXA' in pg.evaluate(f"documentoImpressao('fechamento', amostrasDoc().fechamento, '{m}', {{largura:72, secoes:secoesFechamento({{fechSecoes:{{produtos:true, vendedores:true, categorias:true, descontos:true}}}})}}).html"), f'modelo {m}')
    # Modelo KStore (letra de máquina) igual ao atual: totais, valores apurados e módulos
    h = pg.evaluate("documentoImpressao('fechamento', dadosFechamentoCaixa(tabela('caixas').porId(pdv.caixa.id)), 'kstore', {largura:72}).html")
    ok('+ VENDA BRUTA : R$' in h and 'VALORES APURADOS' in h and '|CALCULADO| INFOR. | DIFER. |' in h and 'VENDAS POR MÓDULO' in h and 'TOTAL VENDIDO: R$' in h and 'TOTAL VENDIDO: R$0,00' not in h, 'modelo tradicional: igual ao KStore e com o total vendido certo')
    h = pg.evaluate("documentoImpressao('fechamento', dadosFechamentoCaixa(tabela('caixas').porId(pdv.caixa.id)), 'completo', {largura:72, secoes:secoesFechamento({fechSecoes:{produtos:true, categorias:true, auditoria:true}})}).html")
    ok('ENTRADAS(+)' in h and 'POSIÇÃO FINANCEIRA' in h and 'EXCLUSÃO DE PRODUTOS' in h and 'ATENDIMENTOS ENCERRADOS' in h, 'modelo completo: entradas, posição financeira, exclusões e atendimentos')
    # Envio aos administradores e caixa cego
    pg.evaluate("""()=>{ window.__env = []; window.svcChamar = async (c, o) => { __env.push({c, o}); return {ok:true, enviados:['email']}; };
      armazem.gravar('2kstore.cfg.documentos', {...cfgLer('documentos'), fechEnviar:{email:true, telegram:false, whatsapp:true, pdf:true, xlsx:true}}); }""")
    pg.evaluate("enviarFechamentoCaixa(tabela('caixas').porId(pdv.caixa.id))"); pg.wait_for_timeout(600)
    e = pg.evaluate("__env.at(-1)")
    ok(e and e['c'] == '/avisos/documento' and e['o']['corpo']['canais'] == {'email':True, 'telegram':False, 'whatsapp':True} and [a['nome'][-4:] for a in e['o']['corpo']['anexos']] == ['.pdf', 'xlsx'] and 'FECHAMENTO DE CAIXA' in e['o']['corpo']['titulo'], 'envia aos administradores com PDF e planilha pelos canais marcados')
    ok(pg.evaluate("atob(__env.at(-1).o.corpo.anexos[0].base64).startsWith('%PDF')"), 'anexo é um PDF de verdade')
    pg.evaluate("""()=>{ armazem.gravar('2kstore.cfg.documentos', {...cfgLer('documentos'), fechCego:true, fechEnviar:{}, fechImprimir:'auto'}); __impressos = []; __env = [];
      pdv.caixa = tabela('caixas').salvar({data:new Date().toISOString(), caixa:caixaNumero(), operador:'MARIA', abertura:0, aberto:true});
      const f = formasAtivas()[0]; pdv.venda = novaVendaPdv(); pdv.venda.itens = [{uid:'y', produtoId:'P2', codigo:'2', descricao:'REFRIGERANTE LATA', qtd:1, preco:700, desconto:0}]; gravarVendaPdv({lanc:[{forma:f, recebido:700, parcelas:1}], troco:0}, false); pdv.venda = novaVendaPdv();
      window.liberar = async () => 'Gerente'; window.__dlg = null; window.janelaPdv = async o => { __dlg = o; return {}; }; fecharCaixaPdv(); }""")
    pg.wait_for_timeout(800)
    ok('Caixa cego' in (pg.evaluate("__dlg && __dlg.aviso") or '') and pg.evaluate("__impressos.length") == 0 and pg.evaluate("__env.length") == 1 and pg.evaluate("__env[0].o.corpo.canais.email"), 'caixa cego: nada impresso, fechamento só para os administradores')
    ok(pg.evaluate("tabela('caixas').todos().filter(c => !c.aberto && c.declarado).at(-1).diferenca") == -700, 'caixa cego: o que não foi informado conta como zero na diferença')
    # Tela de configurações
    pg.evaluate("location.hash = '#configuracoes/documentos'"); pg.wait_for_selector('#mdFechImp')
    ok(pg.locator('[data-fsec]').count() == 19 and pg.locator('#mdFechCego').count() == 1 and pg.locator('[data-fenv]').count() == 5 and pg.locator('[data-md="fechamento"]').count() == 1, 'Modelos de documentos: opções e modelo do fechamento')
    if SAIDA: pg.locator('#mdFechImp').scroll_into_view_if_needed(); pg.screenshot(path=SAIDA + '/fech-config.png')
    b.close()
print('\nERROS:', erros if erros else 'nenhum')
