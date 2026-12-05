# Ponte 2kStore ⇄ ACBrMonitor

A 2kStore monta a nota (NF-e modelo 55 ou NFC-e modelo 65) e envia para esta ponte; a ponte repassa ao **ACBrMonitor**, que assina com o certificado A1/A3 e transmite à SEFAZ.

## Como preparar (uma vez)
1. Instale o **ACBrMonitor** (acbr.sourceforge.io) e configure: certificado digital, UF, ambiente (**Homologação** para testes), CSC/ID do CSC (só NFC-e), caminho dos schemas e pasta dos XMLs.
2. No ACBrMonitor, aba *Monitor*, ative **TCP/IP** (porta 3434) e deixe o aplicativo aberto.
3. Instale o **Node.js 16+** e dê dois cliques em `iniciar-ponte.bat`.
4. Na 2kStore, abra Notas fiscais › Configuração fiscal e use "Testar conexão" (consulta o status da SEFAZ).

Opcional: `ponte.json` ao lado do `ponte.js` com `{ "porta":3535, "acbrPorta":3434, "token":"uma-senha" }`. Se definir token, informe o mesmo na 2kStore.

## Teste sem certificado
`node mock-acbr.js` (em outro terminal) imita o ACBrMonitor. Serve só para ver o fluxo da tela; **não emite nota de verdade**.

## Balança (leitura do peso)
A balança fica ligada no computador do caixa e configurada no **ACBrMonitor**, aba *Balança* (modelo, porta COM, velocidade). A 2kStore pede o peso pela ponte (ação `balanca` → `BAL.LePeso`).
No caixa: F12 › 30 (Configura balança) › método **Ponte ACBr** › *Testar leitura* ou *Peso ao vivo*. A tela mostra o peso, o estado (estável, instável, negativo, sobrecarga, sem resposta) e a resposta crua, para o técnico conferir.
Modelos que o ACBrBAL conhece (lista do exemplo do ACBr): Filizola, Toledo, Toledo2180, Urano, LucasTec, Magna, Digitron, Magellan, UranoPOP, Lider, Rinnert, Muller, Saturno, AFTS. Muitas balanças "genéricas" respondem no protocolo Filizola ou Toledo: teste os dois.
Sem ACBrMonitor, dá para usar o método **Porta serial do navegador** (Chrome/Edge): o Windows pergunta a porta só na primeira vez.

### Testar sem balança
1. Simulador de peso no mock: `MOCK_PESO=1.234 node mock-acbr.js` (ou `-1` instável, `-2` negativo, `-9` sem resposta, `-10` sobrecarga; sem a variável ele alterna 0,352 / 1,105 / 0,789).
2. Teste real de porta serial (Windows): instale o **com0com** (gratuito) e crie o par COM10 ⇄ COM11. Rode `node simulador-balanca.js COM11 9600 5` e configure a balança do ACBrMonitor (ou do método porta serial) na **COM10**. Mude o peso editando `peso.txt` (ou `I`, `N`, `S`). O simulador responde ao ENQ no estilo Filizola/Toledo; a validação final é sempre na balança real do cliente.

## Contingência da NFC-e (SEFAZ fora do ar)
Quando a SEFAZ não responde, a 2kStore pede à ponte `criar` (`NFe.CriarNFe`): o ACBr assina a nota com `tpEmis=9` sem transmitir, e a ponte manda imprimir o DANFC-e (`NFe.ImprimirDANFE`). Depois, `enviarXml` (`NFe.EnviarNFe`) transmite o XML já assinado. Para testar sem SEFAZ, crie o arquivo `2kstore-sefaz-fora.flag` na pasta temporária do sistema enquanto o `mock-acbr.js` roda (apague para a SEFAZ "voltar").

## Segurança
A ponte só escuta em 127.0.0.1 (este computador) e só aceita as ações da lista em `ponte.js` (notas, contingência, eventos e CC-e, inutilização, MDF-e, NFS-e, status e leitura da balança). O certificado e a senha ficam no ACBrMonitor, nunca na 2kStore.
