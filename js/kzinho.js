'use strict';
// Assistente K'Zinho — ajudante animado e falante da K'INFOR (padrão da casa).
// FASE GLOBAL: o K'Zinho é UMA instância só, presente em TODAS as telas da
// retaguarda — nasce na tela de login e, quando o usuário entra, a mesma
// instância passa a viver na casca da aplicação (posição fixa), sabendo em
// que tela o usuário está (contexto por rota/hash). Trocar de tela NÃO
// recria o assistente: preferências, estado e visitas são únicos.
// Em cada tela ele tem contexto cadastrado (kzContextos): para que a tela
// serve, 2–4 dicas úteis e os problemas prováveis daquela tela. Na primeira
// visita a uma tela, ele mostra UMA dica curta (a apresentação da tela) e
// marca a visita no aparelho — depois, silêncio: ele só fala quando chamado
// (toque nele, engrenagem de ajustes ou "Chamar o suporte").
// No login ele mantém o comportamento do piloto: convite ("Toque aqui que
// eu te ajudo!"), dicas do acesso com destaque do campo, oferta de erro de
// login (copiar/enviar/print) e a triagem de problemas do acesso.
// VOZ (speechSynthesis, pt-BR): as vozes do aparelho carregam de forma
// assíncrona — a lista é populada no carregamento, no evento voiceschanged
// e a cada interação; a escolha prefere voz pt-BR LOCAL do aparelho. Ao
// aceitar a ajuda (toque no convite), ele FALA a saudação na hora (dentro
// do gesto do usuário, como iOS/Safari e WebViews exigem). Se o aparelho
// não tiver voz disponível ou a fala falhar, ele avisa no balão (uma vez
// por sessão) em vez de falhar em silêncio — e segue ajudando por texto.
// Emotes expressivos estilo "winks" modernos: só transformações CSS sobre
// o mascote oficial, sem vídeo embutido.
// "Chamar o suporte": tenta a dica do problema primeiro e abre o WhatsApp
// da K'INFOR com a mensagem pronta (sistema/versão, tela atual, usuário —
// nunca a senha). Todo texto de erro passa por kzLimpar() (LGPD): apaga
// senha, CPF, CNPJ, cartão, token e e-mail; a senha digitada NUNCA é lida.
// ADAPTAÇÃO: em telas pequenas ou densas (muitos campos/botões) ele fica
// menor, ancorado no canto inferior direito, sem cobrir o conteúdo; com
// diálogo do sistema aberto ele fica atrás (diálogos nativos ficam na
// camada de cima); no PDV ele fica pequeno e discreto, sem falar sozinho;
// quando o rodapé aparece, ele sobe um pouco para não cobrir os botões.
// MINIMIZAR: encolhe para um selo discreto ("ajuda aqui"), para animação,
// voz e timers, mas CONTINUA visível — e, a cada ~4 minutos (sem som), dá
// um pulso curto para lembrar que está ali. Um toque restaura tudo. É pausa
// visível e reversível, diferente de desativar a ajuda (que some com ele).
// Os estados (ajuda/voz/animação/minimizado) PERSISTEM no aparelho.
// Desempenho: animações só com transform/opacity; com a aba oculta tudo
// pausa (timers parados + CSS em pause); desligar a AJUDA para o
// assistente por completo (sem timers nem observadores rodando).
// Preferências salvas neste aparelho:
//   ajuda    -> '2kstore.kzinho.ajuda'     (desligada: ele some)
//   voz      -> '2kstore.kzinho.voz'       (desligada: só o balão)
//   animação -> '2kstore.kzinho.animacao'  (desligada: ele fica parado)
//   minimizado -> '2kstore.kzinho.minimizado'
//   visitas  -> '2kstore.kzinho.visitas'   (telas já apresentadas)
// A animação também respeita o ajuste global do sistema
// (data-animacoes="off") e o "prefers-reduced-motion" na primeira vez.

const kzChaves = {ajuda:'2kstore.kzinho.ajuda', voz:'2kstore.kzinho.voz', animacao:'2kstore.kzinho.animacao', minimizado:'2kstore.kzinho.minimizado', visitas:'2kstore.kzinho.visitas'};
const kzLerPref = (chave, padrao) => { try { return localStorage.getItem(chave) || padrao; } catch { return padrao; } };
const kzGravarPref = (chave, valor) => { try { localStorage.setItem(chave, valor); } catch {} };
const kzAnimPadrao = () => (document.documentElement.dataset.animacoes === 'off' || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) ? 'off' : 'on';
const kzPrefs = {
 ajuda: kzLerPref(kzChaves.ajuda, 'on'),
 voz: kzLerPref(kzChaves.voz, 'on'),
 animacao: kzLerPref(kzChaves.animacao, null) || kzAnimPadrao()
};
const kzAnimLigada = () => kzPrefs.animacao === 'on' && document.documentElement.dataset.animacoes !== 'off';
let kzVisitas = {};
try { kzVisitas = JSON.parse(localStorage.getItem(kzChaves.visitas) || '{}') || {}; } catch { kzVisitas = {}; }
const kzSalvarVisitas = () => { try { localStorage.setItem(kzChaves.visitas, JSON.stringify(kzVisitas)); } catch {} };

// ---------- dicas e problemas do LOGIN (piloto) ----------
const kzDicas = [
 {t:'Oi! Eu sou o K’Zinho, seu ajudante! Toque em mim que eu te mostro os caminhos.', emote:'aceno'},
 {t:'O código 0 é o administrador da loja — o usuário master dela.', emote:'apontar', alvo:'#lCodigo'},
 {t:'Cada usuário entra com a própria senha. Quem define e troca as senhas é o administrador, em Configurações › Usuários.', emote:'apontar', alvo:'#lSenha'},
 {t:'O gerente (código 1) nasce sem senha: quem define é o administrador, em Configurações › Usuários.', emote:'pensar'},
 {t:'Digitou o código, eu já preencho o usuário para você. E vale o contrário também!', emote:'rir'},
 {t:'Errou a senha algumas vezes? O sistema faz uma pausinha de 1 minuto. Respira fundo e tenta de novo.', emote:'pensar'},
 {t:'Travou em alguma coisa? Toque em “Chamar o suporte” aqui embaixo que eu já levo a mensagem prontinha para a K’Infor.', emote:'comemorar'}
];
const kzProblemasLogin = [
 {id:'entrar', rotulo:'Não consigo entrar', dica:'Confere comigo: o código 0 é o administrador da loja — e veja se o Caps Lock está ligado, porque a senha diferencia maiúsculas de minúsculas!'},
 {id:'senha', rotulo:'Esqueci a senha', dica:'Quem redefine a senha é o administrador (usuário 0), em Configurações › Usuários. Se ninguém souber a senha do administrador, chama o suporte da K’INFOR no WhatsApp que a gente resolve.'},
 {id:'travando', rotulo:'Sistema travando', dica:'Fecha e abre a 2kStore de novo. Se o computador estiver lento, desligue a animação de abertura e a minha animação aqui embaixo, que já ajuda.'},
 {id:'outro', rotulo:'Outro problema', dica:''}
];
const kzProblemasGerais = [
 {id:'travando', rotulo:'Sistema travando', dica:'Fecha e abre a 2kStore de novo. Se o computador estiver lento, desligue as animações em Configurações › Aparência e sistema, que já ajuda.'},
 {id:'nao-funciona', rotulo:'Algo não funciona nesta tela', dica:''},
 {id:'outro', rotulo:'Outro problema', dica:''}
];

// ---------- contextos por tela (o K'Zinho CONHECE o sistema) ----------
// chave = rota (hash sem '#'). serve = apresentação de primeira visita
// (uma fala curta); dicas = 2–4 dicas úteis da tela; problemas = triagem
// provável daquela tela no "Chamar o suporte". discreto = nunca fala
// sozinho naquela tela (PDV em operação).
const kzContextos = {
 'inicio': {nome:'Início', serve:'Oi! Aqui é o Início: cada cartão abre um módulo do sistema — e eu estou em todas as telas, é só tocar em mim ou na engrenagem.', emote:'aceno', dicas:[
  {t:'Toque num cartão para abrir o módulo. Para voltar para cá, toque em “Início” no topo da tela.', emote:'apontar'},
  {t:'A busca “Procurando algo?”, aqui no topo, filtra os cartões conforme você digita.', emote:'pensar'},
  {t:'O botão NOTA FISCAL, no topo, vai direto para a emissão de notas.', emote:'apontar'}]},
 'pdv': {nome:'PDV (frente de caixa)', discreto:true, dicas:[
  {t:'No PDV eu fico quietinho para não atrapalhar a venda. Se precisar de mim, toque na engrenagem.', emote:'aceno'}], problemas:[
  {id:'tef', rotulo:'Maquininha (TEF) não responde', dica:'Não refaça a venda sem conferir: veja se a transação caiu — a função 88 mostra as transações pendentes. O risco aqui é cobrar o cliente duas vezes!'},
  {id:'impressora', rotulo:'A impressora não imprime', dica:'Confira se ela está ligada, com papel e com o cabo firme. Papel térmico virado também não imprime!'},
  {id:'travando', rotulo:'Sistema travando', dica:'Se travar no meio de uma venda, anote o que já foi lançado antes de fechar e abrir de novo.'},
  {id:'outro', rotulo:'Outro problema', dica:''}]},
 'produtos': {nome:'Produtos e cadastros', serve:'Aqui você cuida dos produtos e dos cadastros que eles usam: categorias, unidades de medida, impostos, marcas, setores e mais.', dicas:[
  {t:'Nos campos de pesquisa, tecle F2 para procurar pelo nome.', emote:'apontar'},
  {t:'Componentes são os insumos das receitas da Produção — eles têm cadastro próprio, separado dos produtos de venda.', emote:'pensar'},
  {t:'Cada cadastro (Categorias, Unidades, Marcas…) fica num cartão desta área. A busca no topo filtra a lista aberta.', emote:'apontar'}], problemas:[
  {id:'cadastro', rotulo:'Não acho um cadastro', dica:'Cada cadastro fica num cartão desta área (Categorias, Unidades, Marcas, Setores…). Volta um nível e procura pelo nome do cadastro.'},
  ...kzProblemasGerais]},
 'producao': {nome:'Produção', serve:'Aqui é a Produção: receitas e fichas técnicas, alertas de insumo, pesagem de cubas e o fechamento por peso.', dicas:[
  {t:'Os alertas de insumo avisam quando algo está acabando — dá para ajustar o mínimo de cada insumo na tela de Alertas.', emote:'apontar'},
  {t:'Na pesagem de cubas, o sistema compara os kg com o que foi vendido no PDV e aponta a diferença.', emote:'pensar'},
  {t:'O que é vendido pronto, sem receita, fica separado em Industrializados — não mistura com o estoque da cozinha.', emote:'rir'}], problemas:[
  {id:'alerta', rotulo:'O alerta de insumo está errado', dica:'O alerta usa dois critérios: o estoque mínimo do insumo e a cobertura em dias pelo consumo médio. Ajuste os dois na tela de Alertas configuráveis.'},
  {id:'peso', rotulo:'O fechamento por peso não bate', dica:'Refaça a conta: frente − final − perdas. Confira a tara da cuba — diferença grande (acima de 5%) pode ser perda real, e o sistema sinaliza.'},
  ...kzProblemasGerais]},
 'pessoas': {nome:'Pessoas', serve:'Aqui ficam clientes, fornecedores e funcionários. No cadastro de empresa, a busca pelo CNPJ já puxa razão social, endereço e inscrição estadual.', dicas:[
  {t:'Digitou o CNPJ no cadastro de cliente ou fornecedor? Use a busca: ela preenche os dados da empresa para você.', emote:'apontar'},
  {t:'Nos campos de pesquisa, tecle F2 para procurar a pessoa pelo nome.', emote:'pensar'}], problemas:[...kzProblemasGerais]},
 'pessoas/ponto': {nome:'Ponto dos funcionários', serve:'Aqui é o Ponto: batidas da equipe, escala, tarefas do dia e — se estiver ligado — a foto na batida.', dicas:[
  {t:'A batida é um registro selado: ela nunca se apaga. Se sair errada, o gestor desconsidera com o motivo.', emote:'apontar'},
  {t:'As tarefas da equipe são definidas por escala — cada funcionário marca as suas no dia.', emote:'pensar'}], problemas:[
  {id:'batida', rotulo:'A batida não registra', dica:'Confira se o funcionário está cadastrado e está na escala de hoje. Sem câmera ou sem permissão, a batida registra normalmente, só fica sem a foto.'},
  ...kzProblemasGerais]},
 'agenda': {nome:'Agenda', serve:'Aqui é a Agenda: os compromissos e horários da loja, num lugar só.', dicas:[
  {t:'Toque num dia para ver e lançar os compromissos dele.', emote:'apontar'}]},
 'vendas': {nome:'Vendas', serve:'Aqui você pesquisa as vendas, vê o resumo de caixa, sangrias, devoluções e as metas.', dicas:[
  {t:'A Pesquisa de venda filtra por período, caixa, cliente e forma de pagamento — ótima para achar uma venda específica.', emote:'apontar'},
  {t:'O Resumo de caixa mostra o movimento por funcionário e por turno.', emote:'pensar'}], problemas:[...kzProblemasGerais]},
 'entrega': {nome:'Entrega', serve:'Aqui é a Entrega do varejo: os pedidos que saem para entregar, os entregadores e as taxas.', dicas:[
  {t:'As taxas de entrega por entregador têm relatório próprio, na área de Vendas.', emote:'pensar'}]},
 'os': {nome:'Ordem de serviço', serve:'Aqui são as Ordens de serviço e os orçamentos: abrir, acompanhar e fechar o serviço do cliente.', dicas:[
  {t:'Abra a OS pelo cliente ou pelo equipamento — o histórico do serviço fica todo aqui.', emote:'apontar'}]},
 'ajuda': {nome:'Ajuda e treinamento', serve:'Aqui é a Ajuda e treinamento: os materiais para aprender o sistema. E eu sigo por aqui, em todas as telas!', dicas:[
  {t:'Se a dúvida for de uma tela específica, abre a tela e toca em mim: a minha dica é daquela tela.', emote:'comemorar'}]},
 'financeiro': {nome:'Financeiro', serve:'Aqui é o Financeiro: contas a pagar e a receber, vencimentos e baixas.', dicas:[
  {t:'Nos relatórios de contas, o filtro pode ser pela data de emissão ou pela de vencimento — confira qual está valendo.', emote:'apontar'},
  {t:'Conta vencendo aparece no resumo — vale olhar o Financeiro na abertura do dia.', emote:'pensar'}], problemas:[...kzProblemasGerais]},
 'estoque': {nome:'Estoque', serve:'Aqui é o Estoque: saldo atual, ajustes, transferências entre locais e a lista de compras.', dicas:[
  {t:'Todo ajuste e transferência fica registrado na Movimentação — é lá que se confere qualquer diferença.', emote:'apontar'},
  {t:'A Lista de compras nasce do que está abaixo do mínimo.', emote:'pensar'}], problemas:[
  {id:'saldo', rotulo:'O saldo não bate', dica:'Confira a Movimentação de estoque: todo ajuste, entrada e transferência fica registrado lá, com data e motivo.'},
  ...kzProblemasGerais]},
 'notas-fiscais': {nome:'Notas fiscais', serve:'Aqui é a área fiscal: emitir NF-e e NFC-e, dar entrada em nota pelo XML, MDF-e e exportar os XML do período para a contabilidade.', dicas:[
  {t:'A Emissão fica em “Notas fiscais” aqui dentro; os dados da empresa ficam em Configurações › Loja.', emote:'apontar'},
  {t:'A Exportação de XML monta o pacote do período — é ele que vai para o contador.', emote:'pensar'}], problemas:[
  {id:'rejeitada', rotulo:'Nota foi rejeitada', dica:'Confira a internet e se o certificado digital está válido. Se continuar, chama o suporte com o motivo que aparece na tela — sem a chave da nota, tá?'},
  {id:'certificado', rotulo:'Certificado digital vencido', dica:'Certificado vencido não emite nota — e a renovação é um serviço da K’Infor. Toca em “Chamar no WhatsApp” que eu já levo o pedido prontinho.'},
  ...kzProblemasGerais]},
 'notas-fiscais/notas': {nome:'Notas fiscais — Emissão', serve:'Aqui você emite NF-e e NFC-e, consulta, cancela e reimprime. O aviso no topo da tela diz o ambiente: Homologação é teste, sem valor fiscal; Produção vale de verdade!', emote:'apontar', dicas:[
  {t:'A emissão usa a ponte do ACBrMonitor, no computador da loja: se ela não estiver rodando, a nota não sai.', emote:'apontar'},
  {t:'Séries e o teste de conexão ficam em “Configuração fiscal”, aqui nesta área. Os dados da empresa ficam em Configurações › Loja.', emote:'pensar'},
  {t:'Nota rejeitada? O motivo que aparece na tela diz exatamente o que corrigir — anota ele antes de fechar.', emote:'pensar'}], problemas:[
  {id:'rejeitada', rotulo:'Nota foi rejeitada', dica:'Confira a internet e se o certificado digital está válido. Se a rejeição continuar, chama o suporte com o motivo que aparece na tela — sem a chave da nota, tá?'},
  {id:'certificado', rotulo:'Certificado digital', dica:'Certificado vencido não emite nota: a renovação é um serviço da K’Infor. Toca em “Chamar no WhatsApp” aqui embaixo que eu já levo o pedido prontinho.'},
  {id:'ponte', rotulo:'A nota não sai (ponte/ACBr)', dica:'A emissão passa pela ponte local (ACBrMonitor), no computador da loja. Confira se ela está aberta e rodando, e rode o teste em Configuração fiscal.'},
  {id:'outro', rotulo:'Outro problema', dica:''}]},
 'notas-fiscais/configuracao': {nome:'Configuração fiscal', serve:'Aqui ficam as séries das notas, a ponte do ACBr e o teste de conexão. Os dados da empresa (CNPJ, IE, regime, CSC) ficam em Configurações › Loja.', dicas:[
  {t:'Antes de emitir a primeira nota do dia, o teste de conexão aqui confirma que a ponte está falando com a SEFAZ.', emote:'apontar'}], problemas:[
  {id:'ponte', rotulo:'A ponte não conecta', dica:'Confira se o ACBrMonitor está aberto no computador da loja e se este computador enxerga a pasta da ponte na rede.'},
  ...kzProblemasGerais]},
 'notas-fiscais/entrada': {nome:'Entrada de nota fiscal', serve:'Aqui você dá entrada nas notas dos fornecedores pelo XML: confere os itens e as quantidades antes de lançar no estoque.', dicas:[
  {t:'A quantidade é editável na entrada: veio em fardos e vende em unidades? Ajusta o fator aqui — é o caso clássico do maço × cigarro.', emote:'apontar'},
  {t:'O Assistente de entrada guia o processo passo a passo na primeira vez.', emote:'pensar'}], problemas:[...kzProblemasGerais]},
 'notas-fiscais/mdfe': {nome:'MDF-e', serve:'Aqui você emite o MDF-e, o manifesto das cargas que saem para entrega e transporte.', dicas:[
  {t:'O MDF-e amarra as notas da carga: emite as NF-e primeiro, depois o manifesto.', emote:'apontar'}]},
 'notas-fiscais/exportacao': {nome:'Exportação de XML', serve:'Aqui você exporta os XML das notas do período — é o pacote que vai para a contabilidade.', dicas:[
  {t:'Escolhe o período e exporta: dá para salvar o pacote ou enviar direto.', emote:'apontar'}]},
 'relatorios': {nome:'Relatórios', serve:'Aqui são os Relatórios: escolha o relatório, filtre o período e gere — dá para imprimir, salvar em PDF/Excel e enviar.', dicas:[
  {t:'Quase todo relatório começa pelo período: confere as datas antes de gerar.', emote:'apontar'},
  {t:'O Relatório de Atendimento mostra as vendas por módulo (balcão, mesa, delivery, PDV).', emote:'pensar'}], problemas:[...kzProblemasGerais]},
 'configuracoes': {nome:'Configurações', serve:'Aqui ficam os ajustes do sistema: servidor, ponto de venda, periféricos, permissões e os dados da Loja.', dicas:[
  {t:'Os dados da empresa (CNPJ, inscrições, regime) ficam em Configurações › Loja.', emote:'apontar'},
  {t:'A aparência da tela inicial — cores, organização e animações — fica em “Aparência e sistema”.', emote:'pensar'}], problemas:[...kzProblemasGerais]},
 'configuracoes/loja': {nome:'Configurações — Loja (dados da empresa)', serve:'Aqui são os dados da sua empresa: CNPJ, inscrição estadual, inscrições da NFS-e e o regime tributário. São esses dados que saem nas notas fiscais!', emote:'apontar', dicas:[
  {t:'Confira a inscrição estadual e o regime tributário antes de salvar: eles valem para todas as emissões.', emote:'apontar'},
  {t:'A inscrição municipal e o código IBGE do município são usados na NFS-e, a nota de serviço.', emote:'pensar'},
  {t:'O botão Salvar (ou F10) grava tudo de uma vez — mudou de aba sem salvar, a alteração se perde!', emote:'apontar'}], problemas:[
  {id:'salvar', rotulo:'Não consigo salvar', dica:'Confira se algum campo obrigatório ficou vazio ou no formato errado (o CNPJ tem 14 dígitos, por exemplo). A mensagem da tela aponta o campo.'},
  {id:'cnpj', rotulo:'Queria buscar os dados pelo CNPJ', dica:'A busca automática pelo CNPJ — que já puxa razão social e inscrição estadual — existe hoje no cadastro de Pessoas e de Fornecedores. Aqui na Loja, por enquanto, os dados são digitados.'},
  ...kzProblemasGerais]},
 'configuracoes/sistema': {nome:'Aparência e sistema', serve:'Aqui você muda as cores e a organização da tela inicial, liga e desliga as animações e o mascote — e também cuida dos usuários do sistema.', dicas:[
  {t:'Computador lento? Desligar as animações aqui deixa o sistema mais leve.', emote:'apontar'},
  {t:'O gerente (código 1) nasce sem senha: é nesta área, em Usuários, que o administrador define a senha dele.', emote:'pensar'}], problemas:[...kzProblemasGerais]}
};
function kzResolverContexto(chave) {
 let k = chave || 'inicio';
 while (k) {
  if (kzContextos[k]) return {id:k, ...kzContextos[k]};
  const i = k.lastIndexOf('/');
  if (i < 0) break;
  k = k.slice(0, i);
 }
 let nome = '';
 try {
  if (typeof rotas !== 'undefined' && rotas[chave]) nome = rotas[chave].nome;
  else if (typeof modulos !== 'undefined') nome = (modulos.find(m => m.id === (chave || 'inicio').split('/')[0]) || {}).nome || '';
 } catch {}
 return {id:chave || 'inicio', nome:nome || 'esta tela', serve:'', dicas:[], problemas:null};
}

// ---------- estado ----------
let kzIdx = 0, kzModo = 'convite', kzRodando = false, kzInteragiu = false;
let kzTimerDica = null, kzTimerEmote = null, kzTimerBalao = null, kzTimerEmoteCls = null, kzDestaqueEl = null, kzTimerErro = null;
let kzUltimoErro = '', kzProblemaAtual = '';
let kzObsErro = null, kzErroAlvo = null, kzErroUltimoTexto = '';
let kzMinimizado = kzLerPref(kzChaves.minimizado, 'off') === 'on';
let kzWidget = null, kzModoTela = 'off', kzCtx = null, kzCtxChave = '', kzDicaCtxIdx = 0, kzTimerCtx = null, kzTimerPulso = null, kzTimerResize = null;

const kzEl = id => document.getElementById(id);

// ---------- voz (speechSynthesis) ----------
// As vozes carregam de forma assíncrona: no Chrome/Android a lista nasce
// vazia e chega no evento voiceschanged; no iOS/Safari ela pode só
// aparecer depois da primeira interação. Por isso a lista é (re)carregada
// no início, no voiceschanged e a cada interação — e a fala é sempre
// tentada dentro do gesto do usuário (o toque no convite/botão), que é o
// que destrava o áudio nesses navegadores e em WebViews embutidos.
let kzVozes = [], kzSemVozAvisado = false, kzRetentouSemVoz = false;
function kzCarregarVozes() {
 if (!('speechSynthesis' in window)) return;
 try { const v = speechSynthesis.getVoices() || []; if (v.length) kzVozes = v; } catch {}
}
if ('speechSynthesis' in window) {
 kzCarregarVozes();
 try { speechSynthesis.addEventListener('voiceschanged', kzCarregarVozes); }
 catch { try { speechSynthesis.onvoiceschanged = kzCarregarVozes; } catch {} }
}
function kzEscolherVoz() {
 if (!kzVozes.length) kzCarregarVozes();
 const pts = kzVozes.filter(v => /^pt/i.test(v.lang || ''));
 const brs = pts.filter(v => /pt[-_]BR/i.test(v.lang || ''));
 return brs.find(v => v.localService) || brs[0] || pts.find(v => v.localService) || pts[0] || null;
}
function kzAvisarSemVoz() {
 if (kzSemVozAvisado) return;
 kzSemVozAvisado = true;
 kzMostrarBalao('Neste aparelho, a minha voz não está disponível agora — mas eu sigo te ajudando por aqui, no balão de texto!', false);
}
function kzPararFala() { if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch {} } }
function kzFalar(texto) {
 if (kzPrefs.voz !== 'on' || kzPrefs.ajuda !== 'on' || kzMinimizado || !kzInteragiu) return;
 if (!('speechSynthesis' in window)) { kzAvisarSemVoz(); return; }
 try {
  try { speechSynthesis.resume(); } catch {}
  // No iOS, cancel() logo antes de speak() pode engolir a fala nova:
  // só cancela se houver algo falando ou na fila.
  if (speechSynthesis.speaking || speechSynthesis.pending) { try { speechSynthesis.cancel(); } catch {} }
  const u = new SpeechSynthesisUtterance(texto);
  u.lang = 'pt-BR';
  u.rate = 1.03;
  const v = kzEscolherVoz();
  if (v) u.voice = v;
  u.onerror = ev => {
   const erro = ev && ev.error;
   if (!erro || erro === 'interrupted' || erro === 'canceled') return;
   if (v && !kzRetentouSemVoz) {
    // A voz escolhida pode ser de rede e falhar: tenta uma vez sem voz
    // forçada, deixando o aparelho usar a voz do idioma (pt-BR).
    kzRetentouSemVoz = true;
    try {
     const u2 = new SpeechSynthesisUtterance(texto);
     u2.lang = 'pt-BR'; u2.rate = 1.03;
     u2.onerror = () => kzAvisarSemVoz();
     speechSynthesis.speak(u2);
    } catch { kzAvisarSemVoz(); }
   } else kzAvisarSemVoz();
  };
  speechSynthesis.speak(u);
 } catch { kzAvisarSemVoz(); }
}
// A voz só destrava depois da primeira interação (regra dos navegadores) —
// e é essa interação que também termina de carregar a lista de vozes.
const kzMarcarInteracao = () => { kzInteragiu = true; kzCarregarVozes(); };
['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, kzMarcarInteracao, {capture:true, passive:true}));

// ---------- emotes ----------
const kzMapa = {pulo:'kz-pulo', giro:'kz-giro', aceno:'kz-aceno', rir:'kz-rir', pensar:'kz-pensar', apontar:'kz-apontar', convite:'kz-convite', comemorar:'kz-pulo'};
const kzDur = {'kz-pulo':1000, 'kz-giro':1000, 'kz-aceno':900, 'kz-rir':1100, 'kz-pensar':1700, 'kz-apontar':1100, 'kz-convite':0};
function kzLimparEmote() {
 const bot = kzEl('kzBot');
 if (bot) for (const c of Object.values(kzMapa)) bot.classList.remove(c);
 clearTimeout(kzTimerEmoteCls);
}
function kzEmote(nome) {
 const bot = kzEl('kzBot');
 if (!bot || kzPrefs.ajuda !== 'on' || kzMinimizado) return;
 if (!kzAnimLigada() && nome !== 'convite') return;
 const cls = kzMapa[nome]; if (!cls) return;
 kzLimparEmote();
 void bot.offsetWidth;
 bot.classList.add(cls);
 if (nome === 'comemorar') kzParticulas();
 const d = kzDur[cls];
 if (d) kzTimerEmoteCls = setTimeout(() => bot.classList.remove(cls), d);
}
function kzParticulas() {
 const camada = document.querySelector('#kzinho .kz-particulas');
 if (!camada || !kzAnimLigada()) return;
 const simbolos = ['♥', '★', '✦'], cores = ['#ff3ea5', '#ffd200', '#1fcf7a', '#b13cff'];
 for (let i = 0; i < 7; i++) {
  const s = document.createElement('i');
  s.textContent = simbolos[i % simbolos.length];
  s.style.setProperty('--dx', `${Math.round(Math.random() * 90 - 45)}px`);
  s.style.left = `${18 + Math.random() * 64}%`;
  s.style.color = cores[i % cores.length];
  s.style.fontSize = `${13 + Math.round(Math.random() * 10)}px`;
  camada.appendChild(s);
  setTimeout(() => s.remove(), 1250);
 }
}

// ---------- balão e dicas ----------
function kzMostrarBalao(html, manter = false) {
 const balao = kzEl('kzBalao');
 if (!balao || kzPrefs.ajuda !== 'on' || kzMinimizado) return;
 balao.innerHTML = html;
 balao.hidden = false;
 clearTimeout(kzTimerBalao);
 if (!manter) kzTimerBalao = setTimeout(() => { balao.hidden = true; }, 9000);
}
function kzDestaque(seletor) {
 if (kzDestaqueEl) { kzDestaqueEl.classList.remove('kz-destaque'); kzDestaqueEl = null; }
 if (!seletor) return;
 const alvo = document.querySelector(seletor);
 if (alvo) {
  alvo.classList.add('kz-destaque');
  kzDestaqueEl = alvo;
  setTimeout(() => { alvo.classList.remove('kz-destaque'); if (kzDestaqueEl === alvo) kzDestaqueEl = null; }, 3600);
 }
}
function kzMostrarDica(i, falar = false) {
 const d = kzDicas[i % kzDicas.length];
 kzModo = 'dicas';
 kzMostrarBalao(d.t);
 if (d.emote) kzEmote(d.emote);
 kzDestaque(d.alvo);
 if (falar) kzFalar(d.t);
}
function kzProxima(falar = false) { kzIdx = (kzIdx + 1) % kzDicas.length; kzMostrarDica(kzIdx, falar); }
/* Dica da tela atual (modo global): percorre as dicas do contexto. */
function kzDicaContexto(falar = false) {
 const ctx = kzCtx;
 kzModo = 'dicas';
 if (!ctx || !ctx.dicas || !ctx.dicas.length) {
  kzMostrarBalao('Estou por aqui! Se travar em alguma coisa nesta tela, abre a engrenagem e toca em “Chamar o suporte” que eu já levo a mensagem prontinha.');
  return;
 }
 const d = ctx.dicas[kzDicaCtxIdx % ctx.dicas.length];
 kzDicaCtxIdx++;
 kzMostrarBalao(d.t);
 if (d.emote) kzEmote(d.emote);
 kzDestaque(d.alvo);
 if (falar) kzFalar(d.t);
}
/* Convite inicial do login: chamativo, mas sem insistir — ignorado, ele fica quieto. */
function kzConvite() {
 if (kzPrefs.ajuda !== 'on' || !kzEl('kzBalao') || kzMinimizado || kzModoTela !== 'login') return;
 kzModo = 'convite';
 kzMostrarBalao('Toque aqui que eu te ajudo!', true);
 kzEmote('convite');
 clearTimeout(kzTimerBalao);
 kzTimerBalao = setTimeout(() => { if (kzModo === 'convite') { const b = kzEl('kzBalao'); if (b) b.hidden = true; kzLimparEmote(); } }, 14000);
}
function kzComecar() {
 if (kzRodando) return;
 kzRodando = true;
 kzInteragiu = true;
 kzLimparEmote();
 /* Ao aceitar a ajuda, ele FALA a saudação — é assim que o usuário ouve
    que a voz está ativa (a fala sai dentro do toque, como o navegador pede). */
 kzMostrarDica(0, true);
}

// ---------- Chamar o suporte ----------
/* Segurança do pacote de erro/print: apaga padrões sensíveis de qualquer
   texto antes de montar (a senha digitada nunca é lida nem incluída). */
function kzLimpar(txt) {
 if (!txt) return '';
 return String(txt)
  .replace(/(senha|password|passwd|pwd)(\s*[:=]\s*)\S+/gi, '$1$2•••')
  .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, 'CPF •••')
  .replace(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, 'CNPJ •••')
  .replace(/\b\d{13,19}\b/g, '••••')
  .replace(/(token|chave de acesso|api[-_ ]?key)(\s*[:=]\s*)\S+/gi, '$1$2•••')
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, 'e-mail •••');
}
function kzProblemasAtuais() {
 if (kzModoTela === 'login') return kzProblemasLogin;
 return (kzCtx && kzCtx.problemas) || kzProblemasGerais;
}
function kzNomeTelaAtual() {
 if (kzModoTela === 'login') return 'Acesso ao sistema (login)';
 return (kzCtx && kzCtx.nome) || 'esta tela';
}
function kzContexto(problema, erro) {
 const versaoTxt = typeof versao !== 'undefined' ? versao : '';
 const linhas = ['Olá, suporte K’Infor! Preciso de ajuda.',
  `• Sistema: 2kStore — Retaguarda${versaoTxt ? ' — versão ' + versaoTxt : ''}`,
  `• Tela: ${kzNomeTelaAtual()}`];
 if (kzModoTela === 'login') {
  const cod = (kzEl('lCodigo')?.value || '').trim(), usu = (kzEl('lUsuario')?.value || '').trim();
  const quem = [cod && `código ${cod}`, usu].filter(Boolean).join(' / ') || '(não informado)';
  linhas.push(`• Usuário/código digitado: ${quem}`);
 } else {
  let nome = '';
  try { nome = (typeof sessaoAtual === 'function' && sessaoAtual()?.nome) || ''; } catch {}
  if (nome) linhas.push(`• Usuário do sistema: ${kzLimpar(nome)}`);
 }
 linhas.push(`• Problema: ${kzLimpar(problema)}`);
 if (erro) linhas.push(`• Mensagem de erro: ${kzLimpar(erro)}`);
 return linhas.join('\n');
}
function kzMensagemSuporte(problema, erro) {
 return 'https://wa.me/5585987653651?text=' + encodeURIComponent(kzContexto(problema, erro));
}
function kzAbrirSuporte() {
 if (kzPrefs.ajuda !== 'on') { kzPrefs.ajuda = 'on'; kzGravarPref(kzChaves.ajuda, 'on'); kzAplicarPrefs(); }
 kzRodando = true;
 kzModo = 'suporte';
 const painel = kzEl('kzPainel'); if (painel) painel.hidden = true;
 const botoes = kzProblemasAtuais().map(p => `<button type="button" data-kz-prob="${p.id}">${p.rotulo}</button>`).join('');
 kzMostrarBalao(`Poxa, vamos resolver! O que está acontecendo?<span class="kz-opcoes">${botoes}</span>`, true);
 kzEmote('pensar');
 kzLigarOpcoes();
}
function kzLigarOpcoes() {
 const balao = kzEl('kzBalao'); if (!balao) return;
 for (const b of balao.querySelectorAll('[data-kz-prob]')) b.onclick = () => kzEscolheuProblema(b.dataset.kzProb);
 const w = balao.querySelector('[data-kz-whats]'); if (w) w.onclick = () => window.open(w.getAttribute('data-kz-whats'), '_blank');
 const copiar = balao.querySelector('[data-kz-copiar]'); if (copiar) copiar.onclick = () => kzCopiar(kzContexto(kzProblemaAtual, kzUltimoErro));
 const pr = balao.querySelector('[data-kz-print]'); if (pr) pr.onclick = () => kzGerarPrint();
 const ok = balao.querySelector('[data-kz-ok]'); if (ok) ok.onclick = () => { if (kzModoTela === 'login') kzMostrarDica(kzIdx); else kzDicaContexto(); kzEmote('comemorar'); };
}
function kzEscolheuProblema(id) {
 const p = kzProblemasAtuais().find(x => x.id === id); if (!p) return;
 kzProblemaAtual = p.rotulo;
 const link = kzMensagemSuporte(p.rotulo, kzUltimoErro);
 const html = `${p.dica ? p.dica + '<br><br>' : ''}Se ainda precisar, eu já deixo a mensagem prontinha para o suporte (sem a sua senha, fique tranquilo):<span class="kz-opcoes"><button type="button" data-kz-whats="${link}">Chamar no WhatsApp</button>${kzUltimoErro ? '<button type="button" class="kz-sec" data-kz-copiar="1">Copiar o erro</button><button type="button" class="kz-sec" data-kz-print="1">Gerar print</button>' : ''}<button type="button" class="kz-sec" data-kz-ok="1">Já resolvi, obrigado!</button></span>`;
 kzMostrarBalao(html, true);
 if (p.dica) kzFalar(p.dica);
 kzEmote('apontar');
 kzLigarOpcoes();
}

// ---------- erro de login: copiar ou enviar (sempre por escolha do usuário) ----------
function kzCopiar(texto) {
 const feito = () => { kzMostrarBalao('Erro copiado! Agora é só colar onde você quiser.'); kzEmote('comemorar'); };
 const falhou = () => { kzMostrarBalao('Não consegui copiar automaticamente neste navegador — mas o botão “Enviar ao suporte” já leva o erro na mensagem.'); };
 if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(texto).then(feito, falhou); return; }
 try {
  const ta = document.createElement('textarea');
  ta.value = texto; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  ok ? feito() : falhou();
 } catch { falhou(); }
}
function kzOferecerErro(msg) {
 kzUltimoErro = msg;
 if (kzPrefs.ajuda !== 'on' || kzModo === 'suporte' || kzMinimizado) return;
 const html = `Ops, deu um erro: “${msg}”<br>Quer que eu te ajude com ele?<span class="kz-opcoes"><button type="button" data-kz-copiar-erro="1">Copiar o erro</button><button type="button" data-kz-enviar-erro="1">Enviar ao suporte</button><button type="button" data-kz-print-erro="1">Gerar print do erro</button><button type="button" class="kz-sec" data-kz-depois="1">Agora não</button></span>`;
 kzMostrarBalao(html, true);
 kzEmote('pensar');
 const balao = kzEl('kzBalao'); if (!balao) return;
 const copiar = balao.querySelector('[data-kz-copiar-erro]'); if (copiar) copiar.onclick = () => kzCopiar(kzContexto('Erro no login', msg));
 const enviar = balao.querySelector('[data-kz-enviar-erro]'); if (enviar) enviar.onclick = () => window.open(kzMensagemSuporte('Erro no login', msg), '_blank');
 const printBtn = balao.querySelector('[data-kz-print-erro]'); if (printBtn) printBtn.onclick = () => kzGerarPrint();
 const depois = balao.querySelector('[data-kz-depois]'); if (depois) depois.onclick = () => kzMostrarDica(kzIdx);
}

// ---------- print do erro: imagem montada na hora, neste aparelho ----------
// Equivalente leve à captura de tela: em vez de uma biblioteca pesada de
// screenshot do DOM, o K'Zinho desenha num canvas o "cartão do erro"
// (sistema/versão, tela, data/hora, usuário, problema e a mensagem já
// limpa por kzLimpar). O usuário VÊ a prévia no balão antes de baixar;
// nada é enviado automaticamente — ele baixa e anexa no WhatsApp.
function kzQuebrar(g, txt, max) {
 const palavras = String(txt).split(/\s+/), linhas = [];
 let atual = '';
 for (const p of palavras) {
  const t = atual ? atual + ' ' + p : p;
  if (g.measureText(t).width > max && atual) { linhas.push(atual); atual = p; } else atual = t;
 }
 if (atual) linhas.push(atual);
 return linhas.length ? linhas : [''];
}
function kzGerarPrint() {
 try {
  const versaoTxt = typeof versao !== 'undefined' ? versao : '';
  const cv = document.createElement('canvas');
  const g = cv.getContext && cv.getContext('2d');
  if (!g) throw new Error('sem canvas');
  g.font = '17px system-ui, sans-serif';
  const erroLinhas = kzQuebrar(g, kzLimpar(kzUltimoErro || '(sem mensagem)'), 780);
  cv.width = 880; cv.height = 330 + erroLinhas.length * 24;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#603bd1'; g.fillRect(0, 0, cv.width, 86);
  g.fillStyle = '#ffffff'; g.font = 'bold 28px system-ui, sans-serif'; g.fillText('K’INFOR — Suporte', 28, 38);
  g.font = '19px system-ui, sans-serif'; g.fillText('Print do erro — gerado pelo Assistente K’Zinho', 28, 68);
  g.fillStyle = '#241843'; g.font = '17px system-ui, sans-serif';
  let y = 126;
  const linhas = [`Sistema: 2kStore — Retaguarda${versaoTxt ? ' — versão ' + versaoTxt : ''}`, `Tela: ${kzNomeTelaAtual()}`, `Data e hora: ${new Date().toLocaleString('pt-BR')}`, `Problema: ${kzProblemaAtual || 'Erro'}`];
  if (kzModoTela === 'login') {
   const cod = (kzEl('lCodigo')?.value || '').trim(), usu = (kzEl('lUsuario')?.value || '').trim();
   const quem = [cod && `código ${cod}`, usu].filter(Boolean).join(' / ') || '(não informado)';
   linhas.push(`Usuário/código digitado: ${quem}`);
  }
  for (const l of linhas) { g.fillText(l, 28, y); y += 26; }
  y += 6; g.font = 'bold 17px system-ui, sans-serif'; g.fillText('Mensagem de erro:', 28, y); y += 26; g.font = '17px system-ui, sans-serif';
  for (const l of erroLinhas) { g.fillText(l, 28, y); y += 24; }
  y += 14; g.fillStyle = '#635f76'; g.font = '14px system-ui, sans-serif';
  g.fillText('A senha nunca entra neste print. Confira a imagem antes de enviar — ela fica só no seu aparelho.', 28, y);
  const url = cv.toDataURL('image/png');
  kzMostrarBalao(`Aqui está o print do erro — confira a imagem antes de baixar. Ele é gerado aqui no seu aparelho e NÃO é enviado sozinho: você baixa e anexa na conversa do WhatsApp com o suporte, se quiser.<img class="kz-print-img" alt="Print do erro" src="${url}"><span class="kz-opcoes"><button type="button" data-kz-baixar-print="1">Baixar o print</button><button type="button" class="kz-sec" data-kz-voltar-erro="1">Voltar</button></span>`, true);
  const balao = kzEl('kzBalao'); if (!balao) return;
  const b = balao.querySelector('[data-kz-baixar-print]');
  if (b) b.onclick = () => { try { const a = document.createElement('a'); a.href = url; a.download = 'erro-2kstore.png'; document.body.appendChild(a); a.click(); a.remove(); } catch {} kzMostrarBalao('Print baixado! Agora é só anexar na conversa do WhatsApp com o suporte.'); };
  const v = balao.querySelector('[data-kz-voltar-erro]');
  if (v) v.onclick = () => { if (kzUltimoErro) kzOferecerErro(kzUltimoErro); };
 } catch {
  kzMostrarBalao('Neste navegador eu não consegui gerar o print — mas o botão “Copiar o erro” leva o texto completo do erro, sem a sua senha.');
 }
}

// ---------- timers e observador com freio de desempenho ----------
// Com a aba oculta, TUDO pausa (timers parados + CSS em pause via
// .kz-oculto). A rotação automática de dicas/emotes é SÓ do login; no
// sistema, ele não fala sozinho além da apresentação de primeira visita.
// Desligar a AJUDA para o assistente por completo: kzPararTimers() +
// observador desconectado — nada fica rodando.
function kzObservarErro() {
 if (kzObsErro) { kzObsErro.disconnect(); kzObsErro = null; }
 if (!kzErroAlvo || kzPrefs.ajuda !== 'on' || kzModoTela !== 'login') return;
 kzObsErro = new MutationObserver(() => {
  const txt = (kzErroAlvo.textContent || '').trim();
  if (!txt || txt === kzErroUltimoTexto || /Aguarde \d+ segundo/.test(txt)) return;
  kzErroUltimoTexto = txt;
  clearTimeout(kzTimerErro);
  kzTimerErro = setTimeout(() => kzOferecerErro(txt), 700);
 });
 kzObsErro.observe(kzErroAlvo, {childList:true, characterData:true, subtree:true});
}
function kzTickDica() { if (kzRodando && kzModo === 'dicas' && kzPrefs.ajuda === 'on' && !document.hidden && kzModoTela === 'login' && kzEl('formLogin')) kzProxima(false); }
function kzTickEmote() {
 if (!kzRodando || kzModo !== 'dicas' || kzPrefs.ajuda !== 'on' || !kzAnimLigada() || document.hidden || kzModoTela !== 'login' || !kzEl('formLogin')) return;
 if (Math.random() < 0.55) return;
 const es = ['rir', 'pensar', 'aceno', 'giro'], e = es[Math.floor(Math.random() * es.length)];
 if (e === 'pensar') {
  const balao = kzEl('kzBalao');
  if (balao && !balao.hidden) { const atual = balao.innerHTML; balao.textContent = 'Hmm… deixa eu pensar numa dica boa…'; setTimeout(() => { if (kzModo === 'dicas' && balao.isConnected) balao.innerHTML = atual; }, 1800); }
 }
 kzEmote(e);
}
function kzIniciarTimers() {
 if (kzTimerDica || kzTimerEmote) return;
 if (kzPrefs.ajuda !== 'on' || document.hidden || kzMinimizado || !kzWidget) return;
 if (kzModoTela !== 'login') return;
 /* rotação de dicas do login: só o texto; a voz é no toque */
 kzTimerDica = setInterval(kzTickDica, 11000);
 /* emotes espontâneos do login enquanto a ajuda está ativa */
 kzTimerEmote = setInterval(kzTickEmote, 7000);
}
function kzPararTimers() {
 clearInterval(kzTimerDica); clearInterval(kzTimerEmote);
 kzTimerDica = kzTimerEmote = null;
 clearTimeout(kzTimerBalao); clearTimeout(kzTimerErro); clearTimeout(kzTimerCtx);
}
document.addEventListener('visibilitychange', () => {
 if (document.hidden) { kzPararTimers(); clearTimeout(kzTimerPulso); if (kzWidget) kzWidget.classList.add('kz-oculto'); }
 else { if (kzWidget) kzWidget.classList.remove('kz-oculto'); kzIniciarTimers(); kzAgendarPulso(); }
});

// ---------- minimizar: pausa visível e reversível num toque ----------
// Encolhe para o selo discreto e PARA o serviço ativo (animação, voz e
// timers de dica) — mas ele continua ali. Minimizado, a cada ~4 minutos
// (240 s, sem som) ele dá um pulso curto para lembrar que está ali; se o
// usuário restaurar e minimizar de novo, o intervalo recomeça do zero.
// Um toque nele ou no selo restaura tudo. Diferente de desativar a ajuda.
function kzAgendarPulso() {
 clearTimeout(kzTimerPulso); kzTimerPulso = null;
 if (!kzMinimizado || kzPrefs.ajuda !== 'on') return;
 kzTimerPulso = setTimeout(kzPulsoMini, 240000);
}
function kzPulsoMini() {
 kzTimerPulso = null;
 if (!kzMinimizado || kzPrefs.ajuda !== 'on') return;
 if (!document.hidden && kzAnimLigada() && !document.body.classList.contains('pdv-ativo') && kzWidget) {
  kzWidget.classList.add('kz-pulso');
  setTimeout(() => { if (kzWidget) kzWidget.classList.remove('kz-pulso'); }, 1900);
 }
 kzAgendarPulso();
}
function kzMinimizar() {
 if (kzPrefs.ajuda !== 'on' || kzMinimizado) return;
 kzMinimizado = true;
 kzGravarPref(kzChaves.minimizado, 'on');
 kzPararTimers();
 kzPararFala();
 kzLimparEmote();
 const balao = kzEl('kzBalao'); if (balao) balao.hidden = true;
 const painel = kzEl('kzPainel'); if (painel) painel.hidden = true;
 if (kzWidget) kzWidget.classList.add('kzinho-min');
 const selo = kzEl('kzMiniRotulo'); if (selo) selo.hidden = false;
 kzSincChipsMin();
 kzAgendarPulso();
}
function kzRestaurar() {
 if (!kzMinimizado) return;
 kzMinimizado = false;
 kzGravarPref(kzChaves.minimizado, 'off');
 clearTimeout(kzTimerPulso); kzTimerPulso = null;
 if (kzWidget) { kzWidget.classList.remove('kzinho-min'); kzWidget.classList.remove('kz-pulso'); }
 const selo = kzEl('kzMiniRotulo'); if (selo) selo.hidden = true;
 kzSincChipsMin();
 kzInteragiu = true;
 kzIniciarTimers();
 kzMostrarBalao('Voltei! Toque em mim que eu te ajudo!');
 kzEmote('aceno');
 kzFalar('Voltei! Toque em mim que eu te ajudo!');
}
function kzSincChipsMin() {
 for (const id of ['kzMinBtn', 'kzMinBtnP']) { const b = kzEl(id); if (b) b.textContent = kzMinimizado ? 'Restaurar' : 'Minimizar'; }
}

// ---------- controles ----------
function kzSincChip(id, valor) {
 const b = kzEl(id); if (!b) return;
 b.setAttribute('aria-pressed', valor === 'on' ? 'true' : 'false');
 b.classList.toggle('off', valor !== 'on');
}
function kzAplicarPrefs() {
 if (kzWidget) {
  kzWidget.hidden = kzPrefs.ajuda !== 'on';
  kzWidget.classList.toggle('kz-parado', !kzAnimLigada());
  kzWidget.classList.toggle('kzinho-min', kzMinimizado);
 }
 for (const [id, valor] of [['kzAjudaBtn', kzPrefs.ajuda], ['kzVozBtn', kzPrefs.voz], ['kzAnimBtn', kzPrefs.animacao], ['kzAjudaBtnP', kzPrefs.ajuda], ['kzVozBtnP', kzPrefs.voz], ['kzAnimBtnP', kzPrefs.animacao]]) kzSincChip(id, valor);
 for (const id of ['kzVozBtn', 'kzAnimBtn', 'kzVozBtnP', 'kzAnimBtnP']) { const b = kzEl(id); if (b) b.disabled = kzPrefs.ajuda !== 'on'; }
 if (kzPrefs.ajuda !== 'on' || kzPrefs.voz !== 'on') kzPararFala();
 if (kzPrefs.ajuda !== 'on') {
  const balao = kzEl('kzBalao'); if (balao) balao.hidden = true;
  const painel = kzEl('kzPainel'); if (painel) painel.hidden = true;
  kzLimparEmote(); kzPararTimers(); clearTimeout(kzTimerPulso);
  if (kzObsErro) { kzObsErro.disconnect(); kzObsErro = null; }
 } else { kzObservarErro(); kzIniciarTimers(); kzAgendarPulso(); }
}
function kzAlternarAjuda() { kzPrefs.ajuda = kzPrefs.ajuda === 'on' ? 'off' : 'on'; kzGravarPref(kzChaves.ajuda, kzPrefs.ajuda); kzAplicarPrefs(); if (kzPrefs.ajuda === 'on') { if (kzModoTela === 'login') kzConvite(); } else kzRodando = false; }
function kzAlternarVoz() {
 kzPrefs.voz = kzPrefs.voz === 'on' ? 'off' : 'on';
 kzGravarPref(kzChaves.voz, kzPrefs.voz);
 kzAplicarPrefs();
 /* Ligou a voz pelo menu: fala uma frase curta para o usuário OUVIR que
    ela está ativa (o toque no chip é a interação que o navegador pede). */
 if (kzPrefs.voz === 'on') { kzInteragiu = true; kzFalar('Voz ligada! Eu sou o K’Zinho e vou te ajudar por aqui.'); }
}
function kzAlternarAnim() { kzPrefs.animacao = kzPrefs.animacao === 'on' ? 'off' : 'on'; kzGravarPref(kzChaves.animacao, kzPrefs.animacao); kzAplicarPrefs(); if (kzPrefs.animacao !== 'on') kzLimparEmote(); }
function kzAlternarMin() { if (kzMinimizado) kzRestaurar(); else kzMinimizar(); }

// ---------- montagem: UMA instância, do login para o sistema inteiro ----------
function kzGarantirWidget() {
 if (kzWidget) return kzWidget;
 const embrulho = document.createElement('div');
 embrulho.innerHTML = `<div class="kzinho kz-global" id="kzinho">
   <div class="kzinho-balao" id="kzBalao" role="status" hidden></div>
   <div class="kz-painel" id="kzPainel" hidden>
    <button type="button" class="kz-chip" id="kzDicaTelaBtn" title="Ouvir a dica desta tela">Dica desta tela</button>
    <button type="button" class="kz-chip" id="kzAjudaBtnP" aria-pressed="true" title="Mostrar ou esconder o K’Zinho">Ajuda</button>
    <button type="button" class="kz-chip" id="kzVozBtnP" aria-pressed="true" title="O K’Zinho fala as dicas em voz alta">Voz</button>
    <button type="button" class="kz-chip" id="kzAnimBtnP" aria-pressed="true" title="O K’Zinho se mexe e faz emotes">Animação</button>
    <button type="button" class="kz-chip" id="kzMinBtnP" title="Minimizar o K’Zinho: ele fica quietinho num cantinho — um toque e ele volta">Minimizar</button>
    <button type="button" class="kz-chip kz-suporte" id="kzSuporteBtnP" title="Pedir ajuda ao suporte da K’INFOR no WhatsApp">Chamar o suporte</button>
   </div>
   <div class="kz-base">
    <button type="button" class="kz-menu-btn" id="kzMenuBtn" aria-label="Ajustes do K’Zinho" title="Ajustes do K’Zinho: dica da tela, voz, animação, minimizar e suporte">⚙</button>
    <button type="button" class="kzinho-bot" id="kzBot" aria-label="K’Zinho, assistente da K’INFOR. Toque para ouvir a dica."><img src="assets/mascote.png" alt="" draggable="false"><span class="kz-particulas" aria-hidden="true"></span></button>
    <button type="button" class="kzinho-mini-rotulo" id="kzMiniRotulo" hidden>K’Zinho · ajuda aqui</button>
   </div>
  </div>`;
 kzWidget = embrulho.firstElementChild;
 kzEl2Wire();
 return kzWidget;
}
function kzEl2Wire() {
 /* O widget ainda está fora do documento nesta hora: busca dentro dele. */
 const q = id => kzWidget.querySelector('#' + id);
 q('kzBot').onclick = () => {
  if (kzPrefs.ajuda !== 'on') return;
  kzInteragiu = true;
  if (kzMinimizado) { kzRestaurar(); return; }
  if (kzModoTela === 'login') {
   if (!kzRodando) { kzComecar(); return; }
   if (kzModo === 'suporte') { kzMostrarDica(kzIdx); return; }
   kzProxima(true);
   return;
  }
  if (kzModo === 'suporte') { kzDicaContexto(true); return; }
  kzDicaContexto(true);
 };
 q('kzMenuBtn').onclick = () => {
  if (kzPrefs.ajuda !== 'on' || kzMinimizado) return;
  kzInteragiu = true;
  const p = q('kzPainel'); if (p) p.hidden = !p.hidden;
 };
 q('kzDicaTelaBtn').onclick = () => { const p = q('kzPainel'); if (p) p.hidden = true; if (kzModoTela === 'login') { if (!kzRodando) kzComecar(); else kzProxima(true); } else kzDicaContexto(true); };
 q('kzAjudaBtnP').onclick = kzAlternarAjuda;
 q('kzVozBtnP').onclick = kzAlternarVoz;
 q('kzAnimBtnP').onclick = kzAlternarAnim;
 q('kzMinBtnP').onclick = kzAlternarMin;
 q('kzSuporteBtnP').onclick = () => kzAbrirSuporte();
 q('kzMiniRotulo').onclick = () => kzRestaurar();
 if (kzMinimizado) { const selo = q('kzMiniRotulo'); if (selo) selo.hidden = false; }
 kzSincChipsMin();
}
/* No login, os controles também aparecem em linha no cartão (piloto). */
function kzGarantirControlesLogin(cartao) {
 if (kzEl('kzAjudaBtn')) return;
 const esquerda = cartao.querySelector('.acesso-esquerda');
 if (!esquerda) return;
 const controles = document.createElement('div');
 controles.className = 'kzinho-controles';
 controles.innerHTML = `<span class="kzinho-titulo">Assistente K’Zinho</span>
  <button type="button" class="kz-chip" id="kzAjudaBtn" aria-pressed="true" title="Mostrar ou esconder o K’Zinho">Ajuda</button>
  <button type="button" class="kz-chip" id="kzVozBtn" aria-pressed="true" title="O K’Zinho fala as dicas em voz alta">Voz</button>
  <button type="button" class="kz-chip" id="kzAnimBtn" aria-pressed="true" title="O K’Zinho se mexe e faz emotes">Animação</button>
  <button type="button" class="kz-chip" id="kzMinBtn" title="Minimizar o K’Zinho: ele fica quietinho num cantinho, sem animação nem voz — um toque e ele volta">Minimizar</button>
  <button type="button" class="kz-chip kz-suporte" id="kzSuporteBtn" title="Pedir ajuda ao suporte da K’INFOR no WhatsApp">Chamar o suporte</button>`;
 esquerda.appendChild(controles);
 kzEl('kzAjudaBtn').onclick = kzAlternarAjuda;
 kzEl('kzVozBtn').onclick = kzAlternarVoz;
 kzEl('kzAnimBtn').onclick = kzAlternarAnim;
 kzEl('kzMinBtn').onclick = kzAlternarMin;
 kzEl('kzSuporteBtn').onclick = () => kzAbrirSuporte();
 kzSincChipsMin();
 kzAplicarPrefs();
}

// ---------- contexto e adaptação às telas ----------
function kzAplicarContexto() {
 if (kzModoTela !== 'global' || !kzWidget) return;
 const chave = (location.hash.slice(1) || 'inicio').split('?')[0];
 const ctx = kzResolverContexto(chave);
 const mudou = !kzCtx || ctx.id !== kzCtx.id;
 if (mudou) { kzCtx = ctx; kzCtxChave = chave; }
 if (mudou) {
  kzDicaCtxIdx = 0;
  kzAvaliarDensidade();
  /* Primeira visita a esta tela: UMA apresentação curta e pronto. */
  if (ctx.serve && !kzVisitas[ctx.id] && kzPrefs.ajuda === 'on' && !kzMinimizado && !ctx.discreto && !document.body.classList.contains('pdv-ativo')) {
   clearTimeout(kzTimerCtx);
   const idCtx = ctx.id;
   kzTimerCtx = setTimeout(() => {
    if (kzModoTela !== 'global' || !kzCtx || kzCtx.id !== idCtx || kzMinimizado || kzPrefs.ajuda !== 'on') return;
    if (document.querySelector('dialog[open]')) return; /* com diálogo aberto, ele espera — a dica fica para a próxima visita */
    kzVisitas[ctx.id] = 1; kzSalvarVisitas();
    kzModo = 'dicas';
    kzMostrarBalao(ctx.serve);
    if (ctx.emote) kzEmote(ctx.emote);
   }, 700);
  }
 }
}
function kzAvaliarDensidade() {
 if (!kzWidget) return;
 let n = 0;
 try { n = document.querySelectorAll('#tela input, #tela select, #tela textarea, #tela button').length; } catch {}
 /* Tela densa (muitos campos/botões) ou baixa: ele encolhe para não atrapalhar. */
 kzWidget.classList.toggle('kz-denso', n > 30 || window.innerHeight < 480);
}
addEventListener('hashchange', () => { if (kzModoTela === 'global') kzAplicarContexto(); });
addEventListener('resize', () => { clearTimeout(kzTimerResize); kzTimerResize = setTimeout(kzAvaliarDensidade, 250); });
/* Quando o rodapé entra na tela, ele sobe um pouco para não cobrir os botões dele. */
try {
 const rp = kzEl('rodape');
 if (rp && 'IntersectionObserver' in window) new IntersectionObserver(es => { for (const e of es) { if (kzWidget) kzWidget.classList.toggle('kz-sobre-rodape', e.isIntersecting); } }).observe(rp);
} catch {}

/* Presença: a MESMA instância mora no cartão de login enquanto o login
   está na tela e passa para a casca da aplicação (body, posição fixa)
   quando o usuário entra. Ao sair (logout), volta para o login. Se o
   cartão for destruído na entrada (innerHTML limpo), a referência em
   kzWidget resgata a instância e ela é remontada no body. */
function kzSincronizar() {
 const form = kzEl('formLogin');
 if (form) {
  const cartao = form.closest('.acesso-cartao');
  if (!cartao) return;
  kzGarantirWidget();
  if (kzModoTela === 'login' && kzWidget.parentElement === cartao) { kzGarantirControlesLogin(cartao); return; }
  cartao.appendChild(kzWidget);
  kzWidget.classList.add('kz-no-login');
  kzWidget.classList.remove('kz-global');
  const entrando = kzModoTela !== 'login';
  kzModoTela = 'login';
  kzCtx = null; kzCtxChave = '';
  kzGarantirControlesLogin(cartao);
  kzAplicarPrefs();
  kzErroAlvo = kzEl('lErro');
  kzObservarErro();
  if (entrando) { kzRodando = false; kzModo = 'convite'; kzUltimoErro = ''; kzProblemaAtual = ''; kzErroUltimoTexto = ''; kzConvite(); }
  kzIniciarTimers();
  return;
 }
 if (!document.body.classList.contains('sem-sessao')) {
  kzGarantirWidget();
  if (kzModoTela === 'global' && kzWidget.parentElement === document.body) { kzAplicarContexto(); return; }
  document.body.appendChild(kzWidget);
  kzWidget.classList.add('kz-global');
  kzWidget.classList.remove('kz-no-login');
  kzModoTela = 'global';
  kzRodando = false; kzModo = 'dicas'; kzUltimoErro = ''; kzProblemaAtual = '';
  const balao = kzEl('kzBalao'); if (balao) balao.hidden = true;
  if (kzObsErro) { kzObsErro.disconnect(); kzObsErro = null; }
  kzErroAlvo = null;
  kzAplicarPrefs();
  kzAvaliarDensidade();
  kzAplicarContexto();
  return;
 }
 kzModoTela = 'off';
}
new MutationObserver(kzSincronizar).observe(document.body, {attributes:true, attributeFilter:['class']});
if (kzEl('acesso')) new MutationObserver(kzSincronizar).observe(kzEl('acesso'), {childList:true, subtree:true});
kzSincronizar();
