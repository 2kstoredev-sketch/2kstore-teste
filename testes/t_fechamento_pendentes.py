"""Fechamento de caixa com atendimentos pendentes (bloquear ou avisar) e cancelamentos por módulo (mesa, comanda, delivery, balcão),
nas impressões, no PDF/planilha enviados e no texto do WhatsApp. python3 testes/t_fechamento_pendentes.py"""
import os, sys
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
    pg.evaluate("""()=>{ tabela('produtos').salvar({id:'P1', codigo:'1', descricao:'PIZZA CALABRESA', precoVarejo:6590, ativo:true, estoque:10, flags:{}, componentes:[]});
      tabela('produtos').salvar({id:'P2', codigo:'2', descricao:'REFRIGERANTE LATA', precoVarejo:700, ativo:true, estoque:50, flags:{}, componentes:[]});
      window.liberar = async () => 'Gerente'; window.__alertas = []; window.__confirmar = false;
      window.alertaPdv = async (t, x) => { __alertas.push(t + '|' + x); }; window.confirmarPdv = async (t, x) => { __alertas.push(t + '|' + x); return __confirmar; };
      window.__impressos = []; window.imprimirHtml = (h, t) => { __impressos.push(h); return Promise.resolve(); }; }""")
    pg.evaluate("abrirPdv(); pdv.caixa = tabela('caixas').salvar({data:new Date(Date.now()-3600e3).toISOString(), caixa:caixaNumero(), operador:'MARIA', abertura:10000, aberto:true})")
    pg.evaluate("""()=>{ const agora = new Date().toISOString();
      const m4 = garantirContaSalao('mesa', '4', 'LEAL'); lancarItemSalao(m4, porIdProduto('P1'), 1, '', 'CARLOS'); lancarItemSalao(m4, porIdProduto('P2'), 2, '', 'CARLOS');
      const i2 = itensDaContaSalao(m4.ids).find(i => i.produtoId === 'P2'); tabContaItens().salvar({id:i2.id, cancelado:true, canceladoPor:'MARIA', canceladoEm:agora, autorizadoPor:'Gerente', motivoCancelamento:'Pediu errado'});
      const c9 = garantirContaSalao('comanda', '9', 'TESTE'); lancarItemSalao(c9, porIdProduto('P1'), 1, '', 'CARLOS');
      const i9 = itensDaContaSalao(c9.ids)[0]; tabContaItens().salvar({id:i9.id, cancelado:true, canceladoPor:'MARIA', canceladoEm:agora, autorizadoPor:'Gerente', motivoCancelamento:'Cliente foi embora'});
      tabDelivery().salvar({id:'D1', numero:'D1', status:'processo', clienteNome:'ANA', itens:[{produtoId:'P1', descricao:'PIZZA CALABRESA', qtd:1, preco:6590}], taxa:500, pedidoEm:agora});
      tabDelivery().salvar({id:'D2', numero:'D2', status:'cancelado', clienteNome:'BIA', itens:[{produtoId:'P2', descricao:'REFRIGERANTE LATA', qtd:3, preco:700}], taxa:0, pedidoEm:agora, canceladoEm:agora, motivo:'Endereço errado'});
      tabela('vendasSalvas').salvar({data:agora, operador:'MARIA', total:1400, caixa:'1', venda:{itens:[]}}); }""")
    pend = pg.evaluate("atendimentosPendentes()")
    g = {x['k']: (x['q'], x['total']) for x in pend['grupos']}; print(g, pend['q'], pend['total'])
    ok(g == {'mesa': (1, 7249), 'delivery': (1, 7090), 'salvas': (1, 1400)} and pend['total'] == 15739, 'pendentes: mesa 4 (sem o item cancelado, com 10% de serviço), delivery D1 com taxa, venda salva; a comanda toda cancelada não conta')
    # bloqueio
    pg.evaluate("armazem.gravar('2kstore.cfg.documentos', {...cfgLer('documentos'), fechBloqPendentes:true})")
    pg.evaluate("setTimeout(() => fecharCaixaPdv(), 0)"); pg.wait_for_timeout(600)
    pg.wait_for_selector('dialog.pdv-dlg[open]'); al = 'Atendimentos pendentes|' + pg.inner_text('dialog.pdv-dlg[open] form'); print(al.replace('\n', ' / ')[:300])
    pg.screenshot(path='/tmp/fech-bloqueio.png'); pg.click('dialog.pdv-dlg[open] [data-x]'); pg.wait_for_timeout(300)
    ok('NÃO É POSSÍVEL FECHAR' in al.upper() and 'MESAS EM ABERTO: 1' in al.upper() and pg.evaluate("tabela('caixas').porId(pdv.caixa.id).aberto") is True, 'marcado: não deixa fechar e lista o que está pendente')
    # aviso sem bloquear
    pg.evaluate("armazem.gravar('2kstore.cfg.documentos', {...cfgLer('documentos'), fechBloqPendentes:false}); __alertas = []; __confirmar = false; setTimeout(() => fecharCaixaPdv(), 0)"); pg.wait_for_timeout(600)
    pg.wait_for_selector('dialog.pdv-dlg[open]'); t2 = pg.inner_text('dialog.pdv-dlg[open] form'); pg.screenshot(path='/tmp/fech-aviso.png'); pg.click('dialog.pdv-dlg[open] [data-x]'); pg.wait_for_timeout(300)
    ok('Ainda há atendimentos' in t2 and pg.evaluate("tabela('caixas').porId(pdv.caixa.id).aberto") is True, 'desmarcado: avisa e pergunta; "não" mantém o caixa aberto')
    # fecha (pulando a janela de declaração) e grava o retrato dos pendentes
    pg.evaluate("window.__confirmar = true; window.janelaPdv = async () => ({}); setTimeout(() => fecharCaixaPdv(), 0)"); pg.wait_for_timeout(1200)
    cx = pg.evaluate("tabela('caixas').todos().at(-1)")
    ok(cx['aberto'] is False and cx['pendentes']['q'] == 3, 'desmarcado e confirmado: fecha o caixa e guarda os pendentes do momento', cx.get('pendentes', {}).get('q'))
    d = pg.evaluate("dadosFechamentoCaixa(tabela('caixas').todos().at(-1))")
    pm = {m['modulo']: (m['atendimentos'], m['valorAtendimentos'], m['itens'], m['valorItens']) for m in d['cancelamentos']['porModulo']}; print(pm)
    ok(pm.get('Comanda') == (1, 6590, 1, 6590) and pm.get('Delivery') == (1, 2100, 0, 0) and pm.get('Mesa') == (0, 0, 2, 1400), 'cancelamentos por módulo: comanda inteira, delivery, itens da mesa')
    ok(any(a['modulo'] == 'Comanda' and a['motivo'] == 'Cliente foi embora' for a in d['cancelamentos']['atendimentos']), 'atendimento cancelado com motivo')
    # impressões em todos os modelos
    for m in ['simples', 'kstore', 'totalizador', 'varejo', 'restaurante', 'padrao', 'blocos', 'completo', 'a4kinfor', 'a4']:
        h = pg.evaluate("fechamentoHtml(dadosFechamentoCaixa(tabela('caixas').todos().at(-1)), %r)" % m)
        tem_p = 'PENDENTE' in h.upper(); tem_c = 'CANCELAMENTOS' in h.upper() and ('COMANDA' in h.upper())
        ok(tem_p and (tem_c or m == 'completo'), f'modelo {m}: atendimentos pendentes e cancelamentos por módulo')
    h = pg.evaluate("fechamentoHtml(dadosFechamentoCaixa(tabela('caixas').todos().at(-1)), 'kstore')")
    ok('VENDAS/ATENDIMENTOS CANCELADOS: 2' in h and 'ITENS CANCELADOS: 3' in h, 'cupom 80 mm: total de vendas/atendimentos cancelados e de itens cancelados')
    h = pg.evaluate("fechamentoHtml(dadosFechamentoCaixa(tabela('caixas').todos().at(-1)), 'a4')")
    ok('Total de vendas/atendimentos cancelados: 2' in h and 'Total de itens cancelados: 3' in h, 'A4: totais de cancelamento')
    pg.evaluate("armazem.gravar('2kstore.cfg.documentos', {...cfgLer('documentos'), fechSecoes:{pendentes:false, cancelItens:false}})")
    h = pg.evaluate("fechamentoHtml(dadosFechamentoCaixa(tabela('caixas').todos().at(-1)), 'padrao')")
    ok('PENDENTE' not in h.upper() and '<b>Itens cancelados</b>' not in h and  'CANCELAMENTOS' in h, 'opcional: desmarcando, os pendentes e a lista de itens cancelados não saem')
    pg.evaluate("armazem.gravar('2kstore.cfg.documentos', {...cfgLer('documentos'), fechSecoes:{}})")
    r = pg.evaluate("relatorioFechamento(dadosFechamentoCaixa(tabela('caixas').todos().at(-1)))")
    txts = ' | '.join(str(l[0]) for l in r['linhas'])
    ok('Total de vendas/atendimentos cancelados (2)' in txts and 'Total de itens cancelados (3)' in txts, 'PDF/planilha enviados: totais de cancelamento')
    ok('Atendimentos pendentes no fechamento' in txts and 'Mesas em aberto (1)' in txts and 'Cancelamentos por módulo' in txts and 'Itens cancelados' in txts, 'PDF/planilha enviados: pendentes e cancelamentos')
    t = pg.evaluate("textoFechamento(dadosFechamentoCaixa(tabela('caixas').todos().at(-1)))"); print(t[-330:])
    ok('Atendimentos pendentes' in t and 'Total pendente: 3' in t and 'Cancelamentos' in t, 'mensagem (WhatsApp/Telegram/e-mail): pendentes e cancelamentos')
    pg.evaluate("location.hash='#configuracoes/documentos'"); pg.wait_for_timeout(500)
    tx = pg.inner_text('body'); ok('Não deixar fechar o caixa com atendimentos pendentes' in tx and 'Atendimentos pendentes no fechamento' in tx and 'Lista dos itens cancelados' in tx, 'opções nas configurações')
    pg.screenshot(path='/tmp/fech-config.png', full_page=True)
    open('/tmp/fech-amostra.html', 'w').write(pg.evaluate("fechamentoHtml(dadosFechamentoCaixa(tabela('caixas').todos().at(-1)), 'kstore')"))
    print('erros', erros); b.close()
sys.exit(1 if falhas or erros else 0)
