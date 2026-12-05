# Registro da 2kStore no INPI (programa de computador)

O registro é exigido para o ponto valer como REP-P (Portaria 671/2021, art. 91). Também protege a autoria da 2kStore como um todo.

## Antes de começar
- **Certificado digital ICP-Brasil** do titular: e-CNPJ da K'INFOR (ou e-CPF, se o titular for pessoa física). A conta gov.br não basta para assinar a Declaração de Veracidade.
- **Cadastro no e-INPI** (gov.br/inpi › Serviços › Cadastro no e-INPI).
- **GRU código 730** (pedido de registro de programa de computador pelo e-Software). Pague **antes** de enviar o pedido; não agende para depois. O valor está na página do serviço "Solicitar o registro de programa de computador" em gov.br.

## Passo a passo
1. Dê dois cliques em **`gerar-pacote-inpi.bat`** (nesta pasta). Ele junta o código-fonte num `.zip` e gera o arquivo `.hash.txt` com o resumo SHA-512 e SHA-256.
2. **Guarde o `.zip` sem mexer** em pelo menos dois lugares. O INPI não recebe o código, só o resumo; o `.zip` é a sua prova.
3. Emita e pague a **GRU 730** no site do INPI.
4. Abra o **e-Software** e preencha:
   - **Título:** 2kStore
   - **Titular e autor:** K'INFOR SISTEMA PDV (titular) e Gleison Forte (autor)
   - **Data de criação e data de publicação** do programa
   - **Linguagens:** JavaScript, HTML, CSS, PowerShell
   - **Campo de aplicação e tipo de programa:** escolha os códigos da lista do INPI que descrevem gestão comercial, ponto de venda e controle de jornada
   - **Resumo digital (hash):** o algoritmo e o valor do `.hash.txt`
   - **Número da GRU paga**
5. Assine a **Declaração de Veracidade** com o certificado digital e envie. O protocolo sai na hora.
6. Em poucos dias o certificado é publicado na Revista da Propriedade Industrial. Anote o **número do registro** (BR51…).
7. Na 2kStore: **Pessoas › Ponto › Arquivos fiscais do ponto › Dados do registro e do desenvolvedor**, informe o número. Ele passa a sair no AFD, no AEJ, no comprovante e no atestado.

## Versões novas
O registro vale para o programa. A cada versão grande, gere um novo pacote e guarde junto com o anterior. Não é preciso registrar de novo a cada atualização.

## Atenção
Os códigos de campo de aplicação e tipo de programa, a taxa e os prazos são do INPI e mudam: confira na página do serviço antes de preencher. Se preferir, um escritório de propriedade intelectual faz o pedido por você (com procuração).
