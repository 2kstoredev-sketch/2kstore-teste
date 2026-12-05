# Ponte TEF

Liga a 2kStore ao Gerenciador Padrão TEF instalado **neste computador** (SiTef Client, CTFClient/Auttar, PayGo).

1. Instale e configure o gerenciador (o seu provedor fornece). Pastas padrão: SiTef `C:\Cliente\Req` e `C:\Cliente\Resp`; C-TEF `C:\TEF_DIAL\req` e `resp`.
2. Abra `iniciar-ponte-tef.bat` (precisa do Node.js 16+).
3. Na 2kStore: Configurações › TEF, marque "Usar TEF neste caixa" e teste a comunicação. Marque "Pagamento integrado" nas formas de crédito e débito.

`ponte-tef.json` (opcional): `{"modo":"ctef","pastaReq":"","pastaResp":"","empresa":"NOME DA LOJA","token":"","camposExtras":{}}`.

## Mercado Pago Point (sem gerenciador TEF)
A maquininha Point cobra pela internet (API de Orders do Mercado Pago); não precisa de SiTef nem PIN pad. No `ponte-tef.json`:
`{"modo":"mppoint","mp":{"accessToken":"APP_USR-...","terminalId":"NEWLAND_N950__N950NCB801293324"}}`
- **Access Token**: painel de desenvolvedor do Mercado Pago (Suas integrações › aplicação › credenciais de produção). Fica só neste computador.
- **terminalId**: em Configurações › TEF › *Testar comunicação*, a ponte lista as maquininhas da conta. O fim do ID é o número de série da etiqueta atrás da Point.
- A Point precisa estar no **modo PDV** (vinculada à conta e à loja/caixa no Mercado Pago).
- Crédito/débito vêm da forma de pagamento; crédito parcelado usa `parcelas`. A cobrança expira em 3 minutos; se ficar presa na maquininha, cancele na própria Point.
- Opcionais em `mp`: `print_on_terminal` (impressão na Point), `esperaMs`, `intervaloMs`.
- Desfazer e cancelar fazem o **estorno** da order (`/refund`). O NSU guardado na venda é o ID da order.
- **Limite honesto:** testado só contra o simulador `mock-mppoint.js`, montado a partir da documentação pública. Faça a primeira venda real de valor baixo e confira no app do Mercado Pago. Pix pela Point ainda não está nesta ponte.

Teste do modo Point: `node mock-mppoint.js` e o `ponte-tef.json` de teste indicado no começo do arquivo do mock (valor terminado em 13 centavos é recusado).

Teste sem gerenciador: `TEF_REQ=pasta/req TEF_RESP=pasta/resp node mock-tef.js` e a ponte com as mesmas variáveis. Valor terminado em 13 centavos é negado.
