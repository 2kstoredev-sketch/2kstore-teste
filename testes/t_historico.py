import sys, os, json, time, subprocess, urllib.request
# Histórico de vendas do sistema antigo no servidor da loja (2K Service): envio do banco pela tela de migração, importação,
# resumo e consulta na retaguarda. Sobe o 2K Service sozinho (porta 3686, pasta /tmp/th).
#   KSTORE_FDB=banco do KStore com vendas  [RP_BACKUP=backup do RP Food]  python3 testes/t_historico.py
RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FDB, RP = os.environ.get('KSTORE_FDB', ''), os.environ.get('RP_BACKUP', '')
if not os.path.exists(FDB): print('Informe KSTORE_FDB'); sys.exit(0)
from playwright.sync_api import sync_playwright
falhas = []; erros = []
def confere(n, c, x=''):
    print(('OK   ' if c else 'FALHA'), n, x)
    if not c: falhas.append(n)
subprocess.run(['rm', '-rf', '/tmp/th'])
svc = subprocess.Popen(['node', os.path.join(RAIZ, 'servico-2k/servico.js')], env={**os.environ, 'SERVICO_PASTA': '/tmp/th', 'SERVICO_PORTA': '3686'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(50):
    if os.path.exists('/tmp/th/token.txt'): break
    time.sleep(0.2)
time.sleep(0.5); TOKEN = open('/tmp/th/token.txt').read().strip(); URL = 'http://127.0.0.1:3686'
def api(caminho):
    return json.loads(urllib.request.urlopen(urllib.request.Request(URL + caminho, headers={'x-token': TOKEN}), timeout=60).read())
# conta independente do total vendido no banco (lendo direto com o leitor, sem o histórico)
conta = subprocess.run(['node', '-e', """
const fs=require('fs'),{LeitorFdb}=require(process.argv[1]);
(async()=>{const L=await new LeitorFdb(await fs.openAsBlob(process.argv[2]),()=>{},{tabelas:['TRANSACAO'],exigir:'TRANSACAO'}).abrir();let n=0,t=0;for(const x of L.linhasDe('TRANSACAO',['TIPO_TRANSACAO_ID','TOTAL']))if(x.TIPO_TRANSACAO_ID===1){n++;t+=Math.round(x.TOTAL*100)}console.log(JSON.stringify({n,t}))})()""", os.path.join(RAIZ, 'js/leitor-fdb.js'), FDB], capture_output=True, text=True, check=True)
esperado = json.loads(conta.stdout); print('no banco:', esperado)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1300, 'height': 900})
        pg.on('pageerror', lambda e: erros.append(str(e)))
        pg.goto('file://' + RAIZ + '/index.html'); pg.wait_for_function('window.armazemPronto === true')
        pg.evaluate("localStorage.clear(); armazem._mem.clear(); indexedDB.deleteDatabase('2kstore-dados')"); pg.wait_for_timeout(300)
        pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off'); localStorage.setItem('2kstore.servico', JSON.stringify({url:%s, token:%s, estacao:'CX1', rotulo:'Servidor', modo:'', beep:false}))" % (json.dumps(URL), json.dumps(TOKEN)))
        pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1000)
        pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()"); pg.wait_for_timeout(300)
        pg.evaluate("location.hash='#vendas/historico'"); pg.wait_for_timeout(1200)
        confere('tela vazia orienta a importar', 'Nenhum histórico importado ainda' in pg.inner_text('body'))
        pg.evaluate("location.hash='#configuracoes/migracao'"); pg.wait_for_timeout(500); pg.click('[data-fonte=kstore]'); pg.wait_for_timeout(300)
        pg.set_input_files('#ksArq', FDB); pg.wait_for_selector('#ksHistEnviar', timeout=180000)
        pg.click('#ksHistEnviar')
        pg.wait_for_function("ksEstado.hist && (ksEstado.hist.resumo || ksEstado.hist.erro)", timeout=600000)
        h = pg.evaluate("ksEstado.hist"); print({k: v for k, v in h.items() if k != 'resumo'}, {k: h['resumo'][k] for k in ['vendas', 'faturamento', 'de', 'ate']} if h.get('resumo') else '')
        confere('histórico chegou ao servidor e bate com o banco (vendas e faturamento)', h.get('resumo') and h['resumo']['vendas'] == esperado['n'] and h['resumo']['faturamento'] == esperado['t'])
        pg.screenshot(path='/tmp/hist-migracao.png', full_page=True)
        o = api('/historico/origens')['origens']; confere('origem registrada no servidor', len(o) == 1 and o[0]['sistema'] == 'KStore')
        # tela de consulta
        pg.evaluate("location.hash='#vendas/historico'"); pg.wait_for_selector('#hsFiltro', timeout=30000); pg.wait_for_timeout(500)
        t = pg.inner_text('body'); confere('resumo e tabelas na tela', 'Vendas por mês' in t and 'Produtos mais vendidos' in t and 'Formas de pagamento' in t)
        pg.screenshot(path='/tmp/hist-tela.png', full_page=True)
        tot = pg.evaluate("hist.lista.total"); confere('lista com todas as vendas (concluídas + canceladas)', tot == o[0]['vendas'] + o[0]['canceladas'], tot)
        prod = pg.evaluate("hist.resumo.produtos[0]"); pg.click('[data-hp]'); pg.wait_for_timeout(1500)
        lp = pg.evaluate("({total:hist.lista.total, f:hist.f.produto, ok:hist.lista.vendas.every(v=>v.it.some(i=>i[0]===hist.f.produto || i[1].toLowerCase().includes(hist.f.produto.toLowerCase())))})"); print(prod['descricao'], lp)
        confere('clicar no produto filtra as vendas dele', lp['total'] > 0 and lp['ok'])
        pg.click('[data-hv="0"]'); pg.wait_for_timeout(300)
        confere('detalhe da venda abre com itens e pagamento', 'Pagamento:' in pg.inner_text('dialog[open]') or 'Total' in pg.inner_text('dialog[open]'))
        pg.screenshot(path='/tmp/hist-detalhe.png'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300);
        confere('Esc fecha só o detalhe', pg.evaluate("document.querySelectorAll('dialog[open]').length === 0 && !!el('hsLimpar')"))
        mes = sorted(pg.evaluate("Object.keys(hist.resumo.porMes)"))[-1]
        pg.click('#hsLimpar'); pg.wait_for_timeout(800)
        pg.fill('[name=de]', mes + '-01'); import calendar; pg.fill('[name=ate]', '%s-%02d' % (mes, calendar.monthrange(int(mes[:4]), int(mes[5:]))[1])); pg.click('#hsFiltro button.primario'); pg.wait_for_timeout(1500)
        lm = pg.evaluate("({n:hist.lista.total, s:hist.lista.soma, m:hist.resumo.porMes[%s]})" % json.dumps(mes)); print(mes, lm)
        confere('filtro por período bate com o resumo do mês', lm['s'] == lm['m']['total'])
        if os.path.exists(RP):
            pg.evaluate("location.hash='#configuracoes/migracao'"); pg.wait_for_timeout(500); pg.click('[data-fonte=rp]'); pg.wait_for_timeout(300)
            pg.set_input_files('#ksArq', RP); pg.wait_for_selector('#ksHistEnviar', timeout=180000); pg.click('#ksHistEnviar')
            pg.wait_for_function("ksEstado.hist && (ksEstado.hist.resumo || ksEstado.hist.erro)", timeout=600000)
            r = pg.evaluate("ksEstado.hist.resumo"); print({k: r[k] for k in ['sistema', 'vendas', 'canceladas', 'faturamento']})
            confere('RP: 20.588 vendas concluídas e 817 canceladas', r['sistema'] == 'RP Food' and r['vendas'] == 20588 and r['canceladas'] == 817)
            confere('duas origens no servidor', len(api('/historico/origens')['origens']) == 2)
            pg.evaluate("location.hash='#configuracoes/migracao'"); pg.wait_for_timeout(300)
            pg.click('[data-fonte=rp]'); pg.wait_for_timeout(300); pg.set_input_files('#ksArq', RP); pg.wait_for_selector('#ksHistEnviar', timeout=180000); pg.click('#ksHistEnviar')
            pg.wait_for_function("ksEstado.hist && (ksEstado.hist.resumo || ksEstado.hist.erro)", timeout=600000)
            confere('reenviar o mesmo banco substitui (não duplica)', len(api('/historico/origens')['origens']) == 2 and api('/historico/origens')['origens'][0]['vendas'] == 20588)
        print('erros', erros); b.close()
finally:
    svc.terminate()
sys.exit(1 if falhas or erros else 0)
