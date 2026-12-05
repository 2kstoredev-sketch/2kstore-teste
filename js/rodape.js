'use strict';
// Assinatura K’INFOR nos documentos impressos e nas telas: marca, contatos e versão do sistema (ajuda o suporte a saber qual versão o cliente usa).
// Mesma assinatura dos documentos (js/documentos.js): logo da K'INFOR, telefones, site e versão.
const rodapeKinfor = (extra = '', estreito = false) => assinaturaKinfor(extra, estreito);
const rodapeTexto = () => `— ${config.marca} · ${config.telefones} · ${config.site}`;

// Módulos que ainda não se registravam: aparecem nos relatórios de erro com a versão, para o suporte saber o que o cliente usa.
for (const [k, n] of [['nucleo', 'Retaguarda'], ['pdv', '2KPDV'], ['salao', 'Mesas e comandas'], ['delivery', 'Delivery'], ['chamadas', 'Painel de chamadas'], ['tef', 'TEF'], ['fiscal', 'Notas fiscais'], ['implantacao', 'Implantação e licença'], ['financeiro', 'Financeiro'], ['estoque', 'Estoque'], ['producao', 'Produção'], ['agenda', 'Agenda']]) if (typeof registrarModulo === 'function') registrarModulo(k, n, versao);
