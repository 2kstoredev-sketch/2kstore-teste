"""Pix no caixa: QR Code com o valor (BR Code, CRC conferido), chave e copia e cola na tela; confirmação com Enter;
com o banco ligado (2K Service simulado), a venda segue sozinha quando o pagamento cai, e confirmar "na mão" pede permissão.
python3 testes/t_pix.py /caminho/2kstore [pasta-prints]"""
import sys
from playwright.sync_api import sync_playwright
RAIZ = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/2kstore'
SAIDA = sys.argv[2] if len(sys.argv) > 2 else None
erros = []
def ok(c, t):
    print(('OK   ' if c else 'FALHA'), t)
    if not c: erros.append(t)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width':1280, 'height':850})
    pg.on('pageerror', lambda e: erros.append('pageerror: ' + str(e)))
    pg.goto(f'file://{RAIZ}/index.html'); pg.wait_for_function('window.armazemPronto === true')
    pg.evaluate("sessionStorage.setItem(chaveSessao,'u-0'); localStorage.setItem('2kstore.abertura','off')"); pg.reload(); pg.wait_for_function('window.armazemPronto === true'); pg.wait_for_timeout(1500); pg.evaluate("document.body.classList.contains('sem-sessao') && entrarNoSistema()"); pg.wait_for_timeout(300)
    ok(pg.evaluate("PIX.valido('00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D')"), 'CRC igual ao exemplo do manual do Banco Central')
    pg.evaluate("""()=>{ armazem.gravar('2kstore.cfg.loja', {...cfgLer('loja'), razao:'ATACADAO DAS REDES LTDA', cidade:'Fortaleza'});
      const pix = tabela('formasPagamento').todos().find(f => f.descricao === 'PIX');
      tabela('formasPagamento').salvar({id:pix.id, tipo:'PIX', pixTipo:'CNPJ', pixChave:'11.222.333/0001-81', pixNome:'ATACADAO DAS REDES', pixCidade:'FORTALEZA'});
      tabela('produtos').salvar({id:'P1', codigo:'1', descricao:'JOGO DE CAMA', precoVarejo:5540, custo:2000, ativo:true, estoque:10, flags:{}, componentes:[]}); }""")
    def venda():
        pg.evaluate("""()=>{ pdv.caixa = tabela('caixas').salvar({data:new Date().toISOString(), caixa:caixaNumero(), operador:'X', abertura:0, aberto:true});
          pdv.venda = {...novaVendaPdv(), itens:[{uid:'1', produtoId:'P1', codigo:'1', descricao:'JOGO DE CAMA', qtd:1, preco:5540, desconto:0}]};
          window.__pg = null; janelaPagamento(5540).then(r => window.__pg = r); }""")
        pg.wait_for_selector('#pgFormas')
        n = pg.evaluate("formasAtivas().findIndex(f => f.descricao === 'PIX')")
        pg.click(f'#pgFormas [data-f="{n}"]'); pg.wait_for_selector('.pix-dlg')
    venda()
    copia = pg.input_value('.pix-dlg textarea')
    ok(pg.evaluate(f"PIX.valido({copia!r})") and '5802BR' in copia and '540555.40' in copia and '11222333000181' in copia, 'QR com a chave (CNPJ só números) e o valor R$ 55,40')
    ok(pg.is_visible('.pix-qr') and '55,40' in pg.inner_text('.pix-valor'), 'QR Code e valor grandes na tela')
    if SAIDA: pg.screenshot(path=SAIDA + '/pix-caixa.png')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    ok(pg.evaluate("document.querySelector('#pgL').innerText.includes('PIX')") and not pg.is_visible('.pix-dlg'), 'Enter: cliente pagou, Pix lançado no pagamento')
    ok(pg.evaluate("tabela('auditoria').todos().some(a => a.acao === 'Pix confirmado pelo operador')"), 'confirmação manual fica na auditoria')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    # Banco ligado (2K Service simulado): paga sozinho
    pg.evaluate("""()=>{ const pix = tabela('formasPagamento').todos().find(f => f.descricao === 'PIX'); tabela('formasPagamento').salvar({id:pix.id, pixAuto:true});
      window.__chamadas = []; let n = 0;
      window.svcChamar = async (c, o = {}) => { __chamadas.push(c); if (c === '/pix/cobrar') return {ok:true, id:'MP123', copiaECola:PIX.copiaECola({chave:'teste@banco.com', nome:'BANCO', cidade:'SP', valor:o.corpo.valor})};
        if (c.startsWith('/pix/status/')) return {ok:true, pago:++n >= 2, status:n >= 2 ? 'approved' : 'pending', pagador:'Ana'}; return {ok:true}; }; }""")
    venda()
    ok('Esperando o pagamento' in pg.inner_text('#pxSt'), 'com o banco ligado: esperando o pagamento cair')
    pg.wait_for_function("document.querySelector('#pgL') && document.querySelector('#pgL').innerText.includes('PIX')", timeout=12000)
    ok(not pg.is_visible('.pix-dlg') and pg.evaluate("__chamadas.filter(c => c.startsWith('/pix/status/')).length") >= 2, 'banco confirmou: a tela fecha e o Pix entra sozinho')
    b.close()
print('\nERROS:', erros if erros else 'nenhum')
