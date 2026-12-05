'use strict';
// Catálogo único dos módulos que podem ser liberados por cliente. Usado pelo sistema (implantação) e pelo gerador de licença/contrato.
// nucleo = sempre presente (produtos, pessoas, vendas, relatórios, configurações). O resto só aparece se estiver na licença e marcado na implantação.
var CATALOGO_MODULOS = [
 {k:'pdv', nome:'2KPDV (frente de caixa)', grupo:'Vendas'}, {k:'tef', nome:'TEF (cartão integrado SiTef / C-TEF)', grupo:'Vendas'}, {k:'pedidosOnline', nome:'Pedidos online (iFood, 99Food, Mais Delivery, 2Kclick)', grupo:'Vendas'},
 {k:'entrega', nome:'Entrega (varejo: mercadinho, loja de roupa, armarinho)', grupo:'Vendas'},
 {k:'mesa', nome:'Mesas', grupo:'Restaurante', sobDemanda:true}, {k:'comanda', nome:'Comandas', grupo:'Restaurante', sobDemanda:true}, {k:'delivery', nome:'Delivery (restaurante)', grupo:'Restaurante'}, {k:'mobile', nome:'KStore Mobile (garçom no celular)', grupo:'Restaurante'}, {k:'producao', nome:'Produção / fichas técnicas', grupo:'Restaurante'},
 {k:'tamanhos', nome:'Pizza e produtos por tamanho (P, M, G, GG)', grupo:'Restaurante', opcional:true}, {k:'happyHour', nome:'Happy hour e dias de venda do produto', grupo:'Restaurante', opcional:true},
 {k:'os', nome:'Ordem de serviço e orçamento', grupo:'Serviços'}, {k:'nfse', nome:'NFS-e (nota fiscal de serviço)', grupo:'Serviços'}, {k:'chamadas', nome:'Painel de chamadas (clínica, balcão)', grupo:'Serviços'}, {k:'agenda', nome:'Agenda', grupo:'Serviços'},
 {k:'notas', nome:'Notas fiscais NF-e / NFC-e', grupo:'Fiscal'}, {k:'mdfe', nome:'MDF-e (manifesto de carga)', grupo:'Fiscal'}, {k:'distribuicao', nome:'Distribuição de NF-e (notas contra o CNPJ)', grupo:'Fiscal'},
 {k:'financeiro', nome:'Financeiro (contas a pagar e receber)', grupo:'Gestão'}, {k:'estoque', nome:'Estoque', grupo:'Gestão'}, {k:'ponto', nome:'Ponto dos funcionários', grupo:'Gestão'}
];
// sobDemanda: Mesas e Comandas só aparecem se marcadas (um cliente pode usar só mesa, ou só comanda). Instalação antiga que já
// usa mesa ou comanda continua com o que usa.
// opcional: recurso extra de restaurante/bar. Fica DESLIGADO até alguém marcar na Implantação (inclusive em instalação antiga),
// para não aparecer em loja de varejo. Na licença, vem junto com Mesas, Comandas ou Delivery.
var PERFIS_CLIENTE = [
 {id:'varejo', nome:'Varejo (loja de roupa, mercadinho, armarinho)', ativos:['pdv', 'tef', 'notas', 'entrega', 'financeiro', 'estoque']},
 {id:'restaurante', nome:'Restaurante / lanchonete / pizzaria', ativos:['pdv', 'tef', 'notas', 'mesa', 'comanda', 'delivery', 'mobile', 'pedidosOnline', 'producao', 'tamanhos', 'happyHour', 'financeiro', 'estoque']},
 {id:'assistencia', nome:'Assistência técnica (OS e orçamento)', ativos:['pdv', 'os', 'nfse', 'notas', 'financeiro', 'estoque']},
 {id:'clinica', nome:'Clínica / consultório (painel de chamadas)', ativos:['chamadas', 'agenda', 'nfse', 'financeiro']},
 {id:'completo', nome:'Completo (todos os módulos)', ativos:CATALOGO_MODULOS.map(m => m.k)}
];
