# 2Kcloud

Painel da rede de lojas (matriz e filiais) da 2kStore. Roda na VPS com Node.js 22, sem dependências.

- Rodar: `node cloud/servidor/servidor.js` (variáveis `PORTA` 3700, `BANCO`, `HTTPS=1`, `PROXY=1` atrás do Nginx)
- Primeiro usuário (K'INFOR): `node cloud/servidor/admin.js email@kinfor.com.br`
- Instalar na VPS: `GIT_TOKEN=... EMAIL=... DOMINIO=cloud.kinfor.com.br bash cloud/deploy/instalar-cloud.sh`

## Como as lojas se ligam
1. Na Cloud: Lojas › + Nova loja. O token aparece uma vez.
2. Na loja: 2kStore › Integrações › 2K Service › **2Kcloud**: endereço da Cloud e token › Salvar e testar. A rede de caixas precisa estar ligada.
3. O 2K Service envia tudo o que já existe e depois só as mudanças. Sem internet, a loja continua vendendo e envia depois.

## Garantia de número igual ao da loja
- As regras de cálculo ficam em `js/calculos.js` (dia no fuso da loja, venda válida, valor do item, comissão), e são as mesmas na retaguarda, no 2K Service e aqui.
- Com a fila zerada, a loja manda os totais de cada dia. Se não baterem, a Cloud pede o dia e a loja reenvia vendas, caixas e notas daquele dia.
- Cada tela mostra se a conferência bateu e até quando os dados foram recebidos.

## Protocolo (2K Service → Cloud)
`POST /api/loja/sincronizar` com `Authorization: Bearer <token>`:
`{seq, mudancas:[{seq, tabela, id, op, reg}], estoque:{produtoId:saldo}, conferencia:{dia:{qtd,total,canceladas}}, resultados:[{id, ok, erro}], estacoes, pendentes}`
→ `{ok, comandos:[{id, tipo:'salvar'|'estoque'|'prevenda'|'reenviar', ...}]}`.
Comando repetido é ignorado pela loja (pelo id); o cursor da loja só anda depois do "ok".
