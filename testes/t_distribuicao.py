"""Distribuição de NF-e (radar): ciência, XML completo, entrada da nota e foto/NCM pelo código de barras (Cosmos simulado).
Precisa: ACBR_PORTA=3479 node ponte-acbr/mock-acbr.js  e  ACBR_PORTA=3479 PONTE_PORTA=3579 node ponte-acbr/ponte.js
(o teste sobe o 2K Service na 3687 e um Cosmos falso na 3986)"""
import sys, json, os, subprocess, time, threading, http.server, base64
from playwright.sync_api import sync_playwright
RAIZ = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/2kstore'
erros = []
def ok(c, t):
    print(('OK   ' if c else 'FALHA'), t)
    if not c: erros.append(t)
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith('/gtins/7891000100103'):
            assert self.headers.get('X-Cosmos-Token') == 'tok-teste'
            b = json.dumps({'gtin':7891000100103, 'description':'LENCOL CASAL 150 FIOS AZUL', 'ncm':{'code':'63022100'}, 'brand':{'name':'SANTISTA'}, 'thumbnail':'http://127.0.0.1:3986/foto.png'}).encode(); t = 'application/json'; st = 200
        elif self.path == '/foto.png': b = PNG; t = 'image/png'; st = 200
        else: b = b'{}'; t = 'application/json'; st = 404
        self.send_response(st); self.send_header('content-type', t); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass
cos = http.server.HTTPServer(('127.0.0.1', 3986), H); threading.Thread(target=cos.serve_forever, daemon=True).start()
pasta = '/tmp/t_dist'; subprocess.run(['rm', '-rf', pasta]); os.makedirs(pasta)
srv = subprocess.Popen(['node', 'servico-2k/servico.js'], cwd=RAIZ, env={**os.environ, 'SERVICO_PASTA':pasta, 'SERVICO_PORTA':'3687'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(2); tok = open(pasta + '/token.txt').read().strip()
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width':1280, 'height':850})
        pg.on('pageerror', lambda e: erros.append('pageerror: ' + str(e))); pg.on('dialog', lambda d: d.accept())
        pg.goto(f'file://{RAIZ}/index.html'); pg.wait_for_function('window.armazemPronto === true')
        pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1500); pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()"); pg.wait_for_timeout(300)
        pg.evaluate(f"""()=>{{ localStorage.setItem('2kstore.cfg.fiscalPonte', JSON.stringify({{url:'http://127.0.0.1:3579'}})); armazem.gravar('2kstore.cfg.loja', {{...cfgLer('loja'), cnpj:'11.222.333/0001-81', uf:'CE'}});
          svcGravarCfg({{...svcCfg(), url:'http://127.0.0.1:3687', token:'{tok}'}}); }}""")
        r = pg.evaluate("svcChamar('/config', {corpo:{gtin:{token:'tok-teste', url:'http://127.0.0.1:3986'}}})")
        ok(r['ok'], 'token do Cosmos salvo no 2K Service')
        g = pg.evaluate("svcChamar('/gtin/7891000100103', {tempoMs:15000})")
        ok(g['ok'] and g['ncm'] == '63022100' and g['marca'] == 'SANTISTA' and g['imagem'].startswith('data:image/png;base64,'), 'consulta pelo código de barras: descrição, NCM, marca e foto')
        n = pg.evaluate("buscarDistribuicao()")
        ok(n == 2, f'radar: {n} notas emitidas contra o CNPJ')
        reg = pg.evaluate("tabela('distribuicaoNfe').todos().find(x => /Alfa/.test(x.emitente))")
        pg.evaluate("location.hash='#notas-fiscais/distribuicao'"); pg.wait_for_timeout(500)
        ok(pg.is_visible(f'[data-ent="{reg["id"]}"]'), 'botão Dar entrada na nota do fornecedor')
        pg.click(f'[data-ent="{reg["id"]}"]'); pg.wait_for_timeout(1500)
        reg2 = pg.evaluate(f"tabela('distribuicaoNfe').porId('{reg['id']}')")
        ok(reg2['manifestacao'] == 'Ciência da operação' and reg2['tipo'] == 'completa' and '<nfeProc' in reg2.get('xml', ''), 'ciência dada e XML completo baixado')
        ok(pg.is_visible('#dlgXml[open]') and 'LENCOL CASAL' in pg.inner_text('#xmlNotas'), 'tela de entrada aberta com os itens da nota')
        pg.screenshot(path='/tmp/dist_entrada.png')
        pg.fill('#entPct', '60'); pg.click('#entPctAplicar'); pg.wait_for_timeout(200)
        pg.click('#xmlOk'); pg.wait_for_timeout(2500)
        p1 = pg.evaluate("todosProdutos().find(p => p.barras === '7891000100103')")
        ok(p1 and p1['estoque'] == 10 and p1['ncm'] == '63022100' and p1['precoVarejo'] == 8000, 'produto novo criado com estoque, NCM e preço pelo markup (50,00 + 60% = 80,00)')
        ok(pg.evaluate(f"bancoImagens.porProduto('{p1['id']}').then(l => l.length)") == 1, 'foto do produto gravada pelo código de barras')
        ok(pg.evaluate("tabela('notasEntrada').todos().length") == 1 and pg.evaluate("tabela('contasPagar').todos().length") == 1, 'entrada registrada e parcela em contas a pagar')
        pg.evaluate("telaDistribuicao()"); ok('entrada feita' in pg.inner_text('body'), 'radar mostra que a nota já deu entrada')
        b.close()
finally:
    srv.terminate(); cos.shutdown()
print('\nERROS:', erros if erros else 'nenhum')
