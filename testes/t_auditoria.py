"""Auditoria, permissões por cargo com liberação do gerente, reabertura de caixa, alteração de venda com histórico,
e avisos do 2K Service (Telegram simulado). python3 testes/t_auditoria.py /caminho/2kstore"""
import sys, json, subprocess, time, os, threading, http.server
from playwright.sync_api import sync_playwright
RAIZ = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/2kstore'
erros = []
def ok(c, t):
    print(('OK   ' if c else 'FALHA'), t)
    if not c: erros.append(t)
# Telegram simulado
recebidos = []
class H(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        n = int(self.headers.get('content-length', 0)); recebidos.append(json.loads(self.rfile.read(n) or b'{}'))
        self.send_response(200); self.send_header('content-type', 'application/json'); self.end_headers(); self.wfile.write(b'{"ok":true}')
    def log_message(self, *a): pass
tg = http.server.HTTPServer(('127.0.0.1', 3988), H); threading.Thread(target=tg.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width':1280, 'height':850})
    pg.on('pageerror', lambda e: erros.append('pageerror: ' + str(e)))
    pg.goto(f'file://{RAIZ}/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1500); pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()"); pg.wait_for_timeout(400)
    pg.evaluate("""async()=>{ const op = {id:'U-OP', codigo:5, usuario:'maria', nome:'MARIA CANDIDA', perfil:'operador', ativo:true, ...(await montarSenha('maria123'))};
      const ger = {id:'U-GER', codigo:6, usuario:'joao', nome:'JOAO GERENTE', perfil:'gerente', ativo:true, ...(await montarSenha('joao1234'))};
      tabela('usuarios').salvar(op); tabela('usuarios').salvar(ger);
      tabela('produtos').salvar({id:'P1', codigo:'100', descricao:'COBERTOR', precoVarejo:1800, custo:900, ativo:true, estoque:50, flags:{}, componentes:[]}); }""")
    n0 = pg.evaluate("tabela('auditoria').todos().length")
    ok(pg.evaluate("tabela('auditoria').todos().some(a => a.acao === 'Usuário criado' && /MARIA/.test(a.detalhe))"), 'auditoria: usuário criado')
    pg.evaluate("tabela('produtos').salvar({id:'P1', precoVarejo:1990})")
    ok(pg.evaluate("tabela('auditoria').todos().some(a => a.acao === 'Preço alterado' && /18,00 → R\\$\\s?19,90/.test(a.detalhe))"), 'auditoria: preço alterado com antes e depois')
    # operador logado
    pg.evaluate("sessionStorage.setItem(chaveSessao, 'U-OP')")
    ok(pg.evaluate("permite('pdv','Cancelar item')") and not pg.evaluate("permite('pdv','Cancelar venda')") and not pg.evaluate("permite('pdv','Reabrir caixa')"), 'operador: cancela item, mas não cancela venda nem reabre caixa sem liberação')
    ok(pg.evaluate("usuarioPermite(tabela('usuarios').porId('U-GER'),'pdv','Cancelar venda')"), 'gerente pode cancelar venda')
    # cargo configurado nas permissões: Operador sem "Cancelar item"
    pg.evaluate("armazem.gravar('2kstore.perm.pdv', {Operador:['Vender','Abrir o caixa','Fechar o caixa']})")
    ok(not pg.evaluate("permite('pdv','Cancelar item')"), 'permissões por cargo salvas valem no PDV')
    pg.evaluate("localStorage.removeItem('2kstore.perm.pdv')")
    # liberação do gerente (janela do PDV simulada)
    pg.evaluate("pdv.aberto = true; window.__resp=[{u:'joao', s:'errada'},{u:'joao', s:'joao1234'}]; window.janelaPdv = async () => window.__resp.shift() ?? null; window.msgPdv = ()=>{};")
    quem = pg.evaluate("liberar('pdv','Cancelar venda','Venda 10')")
    ok(quem == 'JOAO GERENTE', 'liberação com a senha do gerente: ' + str(quem))
    ok(pg.evaluate("tabela('auditoria').todos().some(a => a.acao === 'Senha de liberação recusada')") and pg.evaluate("tabela('auditoria').todos().some(a => a.acao === 'Liberação do gerente' && a.autorizadoPor === 'JOAO GERENTE')"), 'auditoria: senha recusada e liberação registradas')
    pg.evaluate("window.__resp=[{u:'maria', s:'maria123'}, null]")
    ok(pg.evaluate("liberar('pdv','Cancelar venda')") is None, 'operador não libera para si mesmo')
    # caixa: abrir, venda com desconto/cancelado/prazo, sangria, fechar com diferença, reabrir
    pg.evaluate("""()=>{ pdv.caixa = tabela('caixas').salvar({data:'2026-11-28T12:00:00.000Z', caixa:caixaNumero(), operador:'MARIA CANDIDA', abertura:10000, suprimentos:0, sangrias:0, aberto:true});
      tabela('vendas').salvar({numero:77, data:'2026-11-28T15:00:00.000Z', status:'concluida', caixa:caixaNumero(), caixaSessao:pdv.caixa.id, operador:'MARIA CANDIDA', total:3280, desconto:300, clienteNome:'JHONNY',
        pagamentos:[{forma:'FIADO', tipo:'A prazo', valor:3280}], itens:[{produtoId:'P1', codigo:'100', descricao:'COBERTOR', qtd:2, preco:1790, desconto:300}], cancelados:[{descricao:'TAPETE', qtd:1, valor:2748, usuario:'MARIA CANDIDA', autorizadoPor:'JOAO GERENTE'}]});
      tabela('caixaMov').salvar({caixaId:pdv.caixa.id, data:new Date().toISOString(), tipo:'sangria', forma:'DINHEIRO', valor:5000, motivo:'banco', usuario:'MARIA CANDIDA', autorizadoPor:'JOAO GERENTE'});
      tabela('caixas').salvar({id:pdv.caixa.id, aberto:false, diferenca:-350, fechadoEm:'2026-11-28T23:00:00.000Z', fechadoPor:'MARIA CANDIDA'}); pdv.caixa = null; }""")
    acoes = pg.evaluate("tabela('auditoria').todos().map(a=>a.acao)")
    for a in ['Caixa aberto', 'Desconto na venda', 'Item cancelado na venda', 'Cliente na venda', 'Venda a prazo (fiado)', 'Sangria', 'Caixa fechado']:
        ok(a in acoes, 'auditoria: ' + a)
    ok(pg.evaluate("tabela('auditoria').todos().find(a=>a.acao==='Caixa fechado').gravidade") == 'alta', 'fechamento com diferença é grave')
    # reabrir caixa (lista e janela simuladas)
    pg.evaluate("pdv.aberto = true; window.listaPdv = async () => 0; window.__resp=[{m:'cancelar venda errada'},{u:'joao', s:'joao1234'}]; window.desenharPdv = ()=>{};")
    pg.evaluate("reabrirCaixaPdv()")
    c = pg.evaluate("pdv.caixa")
    ok(c and c['aberto'] and c['reaberturas'][0]['motivo'] == 'cancelar venda errada' and c['reaberturas'][0]['autorizadoPor'] == 'JOAO GERENTE' and c['reaberturas'][0]['diferencaAntes'] == -350, 'caixa reaberto com histórico (motivo, quem liberou, diferença anterior)')
    ok('Caixa reaberto' in pg.evaluate("tabela('auditoria').todos().map(a=>a.acao)"), 'auditoria: caixa reaberto')
    ok(pg.evaluate("vendasDoDiaPdv().some(v => v.numero === 77)"), 'caixa reaberto de outro dia lista as vendas daquele caixa')
    pg.evaluate("window.__resp=[]"); r = pg.evaluate("(async()=>{ const antes = pdv.caixa; await reabrirCaixaPdv(); return pdv.caixa.id === antes.id })()")
    ok(r, 'não reabre outro com um caixa aberto')
    # alteração de venda: original "alterada", nova com histórico; relatórios contam só a nova
    pg.evaluate("""()=>{ const o = tabela('vendas').todos().find(v=>v.numero===77);
      pdv.venda = {...novaVendaPdv(), itens:[{uid:'a', produtoId:'P1', codigo:'100', descricao:'COBERTOR', qtd:1, preco:1790, desconto:0}], substitui:o.id, motivoAlteracao:'cliente devolveu 1', autorizadoAlteracao:'JOAO GERENTE'};
      window.__nova = gravarVendaPdv({lanc:[{forma:{descricao:'DINHEIRO', tipo:'Dinheiro'}, recebido:1790}], troco:0}, false); }""")
    o = pg.evaluate("tabela('vendas').todos().find(v=>v.numero===77)"); nv = pg.evaluate("window.__nova")
    ok(o['status'] == 'alterada' and o['substituidaPorNumero'] == nv['numero'], 'venda original marcada como alterada')
    ok(nv['alteracao']['de'] == 77 and nv['alteracao']['alterados'][0]['de'] == 2 and nv['alteracao']['alterados'][0]['para'] == 1 and nv['alteracao']['motivo'] == 'cliente devolveu 1', 'nova venda com o histórico da alteração')
    ok(not pg.evaluate("CALC.vendaValida(tabela('vendas').todos().find(v=>v.numero===77))") and pg.evaluate(f"CALC.vendaValida(tabela('vendas').porId('{nv['id']}'))"), 'relatório conta só a venda nova')
    ok(any(a['acao'] == 'Venda alterada' and 'COBERTOR: 2,000 → 1,000' in a['detalhe'] for a in pg.evaluate("tabela('auditoria').todos()")), 'auditoria: venda alterada com o que mudou')
    ok(pg.evaluate(f"porIdProduto('P1').estoque") == 50 + 2 - 1, 'estoque: volta 2 da original e sai 1 da nova')
    aud = pg.evaluate("tabela('auditoria').todos()")
    b.close()

# ---- avisos pelo 2K Service (Telegram simulado) ----
pasta = '/tmp/t_avisos'; subprocess.run(['rm', '-rf', pasta]); os.makedirs(pasta)
srv = subprocess.Popen(['node', 'servico-2k/servico.js'], cwd=RAIZ, env={**os.environ, 'SERVICO_PASTA':pasta, 'SERVICO_PORTA':'3689'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(2)
import urllib.request
tok = open(pasta + '/token.txt').read().strip()
def req(m, p, c=None):
    r = urllib.request.Request('http://127.0.0.1:3689' + p, method=m, data=json.dumps(c).encode() if c is not None else None, headers={'x-token':tok, 'content-type':'application/json'})
    return json.loads(urllib.request.urlopen(r).read())
try:
    ok(req('POST', '/config', {'avisos':{'ativo':True, 'loja':'Matriz', 'categorias':['caixa', 'venda'], 'soGraves':False, 'resumoMin':0, 'telegram':{'ativo':True, 'token':'123:ABC', 'chats':'999', 'api':'http://127.0.0.1:3988'}}})['ok'], 'config dos avisos salva')
    ok(req('POST', '/avisos/testar', {})['ok'] and len(recebidos) == 1 and 'Teste de aviso' in recebidos[0]['text'], 'aviso de teste chegou no Telegram')
    lote = [{'uid':'a%d' % i, 'tabela':'auditoria', 'id':a['id'], 'op':'salvar', 'em':a['em'], 'reg':a} for i, a in enumerate(aud)]
    req('POST', '/sync/enviar', {'estacao':'CX1', 'lote':lote}); time.sleep(2)
    esperados = [a for a in aud if a['categoria'] in ('caixa', 'venda')]
    ok(len(recebidos) - 1 == len(esperados), f'avisos só dos assuntos escolhidos: {len(recebidos) - 1} de {len(esperados)}')
    ok(any('Caixa reaberto' in r['text'] and 'Matriz' in r['text'] for r in recebidos), 'aviso de caixa reaberto com o nome da loja')
    cfg = req('GET', '/config')['config']['avisos']
    ok(cfg['telegram']['token'] == '••••', 'token do Telegram não volta para a tela')
finally:
    srv.terminate(); tg.shutdown()
print('\nERROS:', erros if erros else 'nenhum')
