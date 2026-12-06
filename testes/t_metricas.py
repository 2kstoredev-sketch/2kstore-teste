"""Fundação da Política Padrão no 2kStore (ambiente de teste):
P23 — contadores persistidos da instalação (produtos cadastrados, pedidos do dia,
faturamento do dia e do mês) com identificação da instalação;
P20 — usuário zero de suporte oculto e separado do administrador da loja
(não é cadastro, não aparece na gestão, não entra no backup, entra só com a senha do dia).
Uso: python3 testes/t_metricas.py [pasta-do-sistema]  (CHROME=/caminho/do/chrome, opcional)
"""
import os, sys
from datetime import datetime
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright

RAIZ = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FUSO = ZoneInfo('America/Fortaleza')
falhas = []; erros = []
def ok(c, t, x=''):
    print(('OK   ' if c else 'FALHA'), t, x, flush=True)
    if not c: falhas.append(t)

def esperado(pg):
    """Recalcula a expectativa em Python (regra independente) a partir das tabelas cruas."""
    tabs = pg.evaluate("({produtos:tabela('produtos').todos(), vendas:tabela('vendas').todos()})")
    hoje = datetime.now(FUSO).date(); mes = hoje.strftime('%Y-%m')
    r = {'produtosCadastrados': len(tabs['produtos']), 'pedidosHoje': 0, 'faturamentoHoje': 0, 'pedidosMes': 0, 'faturamentoMes': 0}
    for v in tabs['vendas']:
        if v.get('status') == 'cancelada' or not v.get('data'): continue
        d = datetime.fromisoformat(str(v['data']).replace('Z', '+00:00'))
        if d.tzinfo is None: d = d.replace(tzinfo=FUSO)
        d = d.astimezone(FUSO).date()
        if d == hoje: r['pedidosHoje'] += 1; r['faturamentoHoje'] += v.get('total') or 0
        if d.strftime('%Y-%m') == mes: r['pedidosMes'] += 1; r['faturamentoMes'] += v.get('total') or 0
    return r

def confere(pg, rotulo):
    m = pg.evaluate("armazem.ler('2kstore.metricas', null)")
    e = esperado(pg)
    igual = all(m[k] == e[k] for k in e)
    ok(igual, f'contadores conferem ({rotulo})', '' if igual else f'esperado {e}, veio {m}')
    return m

with sync_playwright() as p:
    kw = {}
    if os.environ.get('CHROME'): kw['executable_path'] = os.environ['CHROME']
    b = p.chromium.launch(**kw); pg = b.new_page(viewport={'width': 1280, 'height': 900})
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.goto('file://' + RAIZ + '/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("localStorage.setItem('2kstore.abertura','off')")
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1800)

    # ---------- P23: contadores persistidos ----------
    m0 = pg.evaluate("metricas()")
    ok(m0 and m0.get('formato') == 1 and str(m0['instalacao']['id']).startswith('K2I-'), 'retrato existe: formato 1 + instalação identificada', m0['instalacao']['id'])
    confere(pg, 'base vazia')
    pg.evaluate("""() => { const meioDia = d => { const x = new Date(); x.setHours(12,0,0,0); x.setDate(x.getDate() + d); return x.toISOString(); };
      tabela('produtos').salvar({id:'PM1', descricao:'PRODUTO METRICA 1', precoVarejo:1000, ativo:true});
      tabela('produtos').salvar({id:'PM2', descricao:'PRODUTO METRICA 2', precoVarejo:2000, ativo:true});
      tabela('vendas').salvar({id:'VM1', data:meioDia(0), status:'concluida', total:10000, canal:'balcao', itens:[]});
      tabela('vendas').salvar({id:'VM2', data:meioDia(0), status:'concluida', total:25050, canal:'balcao', itens:[]});
      tabela('vendas').salvar({id:'VM3', data:meioDia(0), status:'cancelada', total:99900, canal:'balcao', itens:[]});
      tabela('vendas').salvar({id:'VM4', data:meioDia(-1), status:'concluida', total:5000, canal:'balcao', itens:[]}); }""")
    pg.wait_for_timeout(900)
    m1 = confere(pg, 'após lançar produtos e vendas')
    ok(m1['pedidosHoje'] == m0['pedidosHoje'] + 2 and m1['faturamentoHoje'] == m0['faturamentoHoje'] + 35050,
       'gancho ao vivo: +2 pedidos hoje e +R$ 350,50 (cancelada fora)', f"{m1['pedidosHoje']}/{m1['faturamentoHoje']}")
    pg.evaluate("tabela('vendas').salvar({id:'VM1', status:'cancelada', motivo:'teste'})")
    pg.wait_for_timeout(900)
    m2 = confere(pg, 'após cancelar uma venda de hoje')
    ok(m2['pedidosHoje'] == m1['pedidosHoje'] - 1 and m2['faturamentoHoje'] == m1['faturamentoHoje'] - 10000, 'cancelar venda de hoje tira do contador')
    pg.evaluate("tabela('produtos').remover('PM2')")
    pg.wait_for_timeout(900)
    m3 = confere(pg, 'após excluir um produto')
    ok(m3['produtosCadastrados'] == m1['produtosCadastrados'] - 1, 'excluir produto tira do contador')
    pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1200)
    m4 = pg.evaluate("metricas()")
    ok(m4['instalacao']['id'] == m0['instalacao']['id'], 'identificação da instalação sobrevive ao recarregar')
    confere(pg, 'após recarregar a página')
    ok(pg.evaluate("'2kstore.metricas' in gerarBackup().itens"), 'retrato vai junto no backup exportável (é dele que o painel da fase 2 vai ler)')

    # ---------- P20: usuário zero oculto e separado ----------
    ok(pg.evaluate("!tabela('usuarios').todos().some(u => u.usuario === 'suporte.kinfor' || u.id === 'u-suporte')"),
       'suporte NÃO é cadastro: nenhum registro na tabela de usuários')
    ok(pg.evaluate("!JSON.stringify(gerarBackup()).includes('suporte.kinfor')"), 'suporte não entra no backup')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-suporte')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1800)
    s = pg.evaluate("sessaoAtual()")
    ok(s and s['usuario'] == 'suporte.kinfor' and s['perfil'] == 'admin', 'sessão do suporte resolve com perfil de administrador', str(s and s['nome']))
    ok(pg.evaluate("pode('usuarios') === true && nomeUsuario() === 'Suporte K’INFOR'"), 'suporte tem acesso total e se identifica nas ações')
    pg.evaluate("location.hash='#configuracoes/sistema'"); pg.wait_for_timeout(900)
    ok(pg.evaluate("![...document.querySelectorAll('[data-usuario]')].some(b => b.dataset.usuario === 'u-suporte')"),
       'gestão de usuários NÃO lista o suporte (nenhum botão de edição dele)')
    ok(pg.evaluate("[...document.querySelectorAll('[data-usuario]')].length === tabela('usuarios').todos().length"),
       'gestão lista só os usuários cadastrados da loja')
    ok(pg.evaluate("abrirUsuario(usuarioSuporte()), !document.getElementById('dlgUsuario').open"), 'editar o suporte pela gestão é recusado')
    pg.evaluate("abrirUsuario(null)"); pg.wait_for_timeout(300)
    pg.fill('#uNome', 'Teste Reserva'); pg.fill('#uUsuario', 'suporte.kinfor'); pg.fill('#uSenha', 'abc12345'); pg.fill('#uSenha2', 'abc12345')
    pg.evaluate("document.getElementById('formUsuario').requestSubmit()"); pg.wait_for_timeout(400)
    ok('reservado' in pg.inner_text('#uErro'), 'criar usuário com o nome do suporte é recusado', pg.inner_text('#uErro'))
    pg.click('#uCancelar'); pg.wait_for_timeout(200)

    # ---------- login: senha do dia é do suporte, não do usuário 0 ----------
    pg.evaluate("sessionStorage.removeItem(chaveSessao)"); pg.reload(); pg.wait_for_function('window.armazemPronto === true')
    pg.wait_for_selector('#formLogin', timeout=8000); pg.wait_for_timeout(400)
    pg.fill('#lUsuario', 'suporte.kinfor'); pg.fill('#lSenha', '0000000000'); pg.click('#lEntrar'); pg.wait_for_timeout(700)
    ok(pg.inner_text('#lErro') == 'Usuário ou senha incorretos.' and pg.evaluate("sessionStorage.getItem(chaveSessao)") is None,
       'suporte com senha errada NÃO entra', pg.inner_text('#lErro'))
    pg.evaluate("window.__sdReal = senhaDoDia; senhaDoDia = async () => true")
    pg.fill('#lUsuario', 'master'); pg.fill('#lSenha', 'qualquer1'); pg.click('#lEntrar'); pg.wait_for_timeout(700)
    ok('ainda não tem senha' in pg.inner_text('#lErro') and pg.evaluate("sessionStorage.getItem(chaveSessao)") is None,
       'usuário 0 NÃO entra mais com a senha do dia (é o admin da loja, com senha própria)', pg.inner_text('#lErro'))
    pg.fill('#lUsuario', 'suporte.kinfor'); pg.fill('#lSenha', 'qualquer1'); pg.click('#lEntrar'); pg.wait_for_timeout(900)
    ok(pg.evaluate("sessionStorage.getItem(chaveSessao)") == 'u-suporte' and pg.evaluate("!document.body.classList.contains('sem-sessao')"),
       'suporte entra com a senha do dia (conferência simulada; a real é a de sempre, sem alteração)')
    # admin da loja com a senha própria dele
    pg.evaluate("async () => { tabela('usuarios').salvar({id:'u-0', ...(await montarSenha('loja12345'))}); }")
    pg.evaluate("sessionStorage.removeItem(chaveSessao)"); pg.reload(); pg.wait_for_function('window.armazemPronto === true')
    pg.wait_for_selector('#formLogin', timeout=8000); pg.wait_for_timeout(400)
    pg.fill('#lUsuario', 'master'); pg.fill('#lSenha', 'loja12345'); pg.click('#lEntrar'); pg.wait_for_timeout(900)
    ok(pg.evaluate("sessionStorage.getItem(chaveSessao)") == 'u-0', 'administrador da loja entra com a senha própria')

    # ---------- PDV: senha do dia destrava a tela de bloqueio ----------
    pg.evaluate("""async () => { tabela('caixas').salvar({id:'CX1', caixa:'1', operador:'master', operadorId:'u-0', aberto:true, data:new Date().toISOString()});
      pdv.caixa = tabela('caixas').porId('CX1'); pdv.aberto = true; bloquearPdv(); }""")
    pg.wait_for_timeout(600)
    ok(pg.evaluate("pdv.bloqueado === true") and pg.query_selector('#pdvBloqueio') is not None, 'PDV bloqueado para o teste de desbloqueio')
    pg.click('#pdvBloqueio'); pg.wait_for_timeout(300); pg.fill('#bqSenha', 'errada123')
    pg.click('#pdvBloqueio .bq-form button[type=submit]'); pg.wait_for_timeout(600)
    ok(pg.inner_text('#bqErro') == 'Senha incorreta.' and pg.evaluate("pdv.bloqueado === true"), 'senha errada não destrava o caixa')
    pg.evaluate("window.__sdReal = senhaDoDia; senhaDoDia = async () => true")
    pg.fill('#bqSenha', 'qualquer'); pg.click('#pdvBloqueio .bq-form button[type=submit]'); pg.wait_for_timeout(600)
    ok(pg.evaluate("pdv.bloqueado === false") and pg.query_selector('#pdvBloqueio') is None, 'senha do dia (suporte) destrava o caixa')
    pg.evaluate("senhaDoDia = window.__sdReal; bloquearPdv()"); pg.wait_for_timeout(500)
    pg.click('#pdvBloqueio'); pg.wait_for_timeout(300); pg.fill('#bqSenha', 'loja12345')
    pg.click('#pdvBloqueio .bq-form button[type=submit]'); pg.wait_for_timeout(600)
    ok(pg.evaluate("pdv.bloqueado === false"), 'senha própria do operador continua destravando')
    b.close()

print('ERROS JS:', erros)
print('RESULTADO:', 'TUDO OK' if not falhas and not erros else f'{len(falhas)} falha(s), {len(erros)} erro(s) JS')
sys.exit(1 if falhas or erros else 0)
