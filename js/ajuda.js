'use strict';
// Ajuda e treinamento: manuais em PDF, slides, vídeos e atalhos para o cliente e para o técnico (implantador).
// Os arquivos ficam na pasta manuais/, ao lado do index.html.
const MATERIAIS = [
 {grupo:'Para quem usa o sistema (cliente)', itens:[
  ['Manual do usuário (PDF)', 'manuais/manual-usuario.pdf', 'Passo a passo de cada tela: vendas, caixa, produtos, OS, entrega, relatórios, painel, celular e o que fazer quando algo dá erro.'],
  ['Slides de treinamento do usuário (PDF)', 'manuais/slides-usuario.pdf', 'Resumo ilustrado para o treinamento presencial com a equipe.'],
  ['Vídeo: primeiros passos e relatórios', 'manuais/videos/01-primeiros-passos.mp4', 'Tour pelo sistema, menu, busca e relatórios.'],
  ['Vídeo: OS, orçamento e NFS-e', 'manuais/videos/02-os-orcamento-nfse.mp4', 'Da entrada do aparelho à entrega e à nota de serviço.'],
  ['Vídeo: entrega e backup', 'manuais/videos/03-entrega-backup.mp4', 'Entrega com código de confirmação e backup na nuvem.']]},
 {grupo:'Para o técnico / implantador', itens:[
  ['Manual técnico e de implantação (PDF)', 'manuais/manual-tecnico.pdf', 'Instalação, 2K Service, ponte ACBr e TEF, licença e contrato (KPixel), implantação por módulos, backup, painel e solução de problemas.'],
  ['Slides de treinamento técnico (PDF)', 'manuais/slides-tecnico.pdf', 'Roteiro da implantação em um dia, com checklists.'],
  ['Checklist de implantação (PDF)', 'manuais/checklist-implantacao.pdf', 'Para imprimir e conferir item a item no cliente.']]}
];
function telaAjuda() {
 tela.innerHTML = cabecalho(ic.listagem, [['Ajuda e treinamento']]) + `<p class="muted">Manuais, slides e vídeos do 2kStore. Se um arquivo não abrir, ele não foi copiado para a pasta <b>manuais</b>: peça à K’INFOR.</p>
 ${MATERIAIS.map(g => `<h2 class="rel-grupo">${esc(g.grupo)}</h2><div class="tabela-area"><table><tbody>${g.itens.map(([n, h, d]) => `<tr><td><a href="${esc(h)}" target="_blank" rel="noopener"><b>${esc(n)}</b></a><br><small>${esc(d)}</small></td></tr>`).join('')}</tbody></table></div>`).join('')}
 <h2 class="rel-grupo">Atalhos que resolvem a maioria dos problemas</h2><ul><li><b>Algo deu errado?</b> Aperte <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>E</kbd> (ou no caixa a função 86), clique em <b>Copiar tudo para suporte</b> e cole no WhatsApp da K’INFOR.</li><li><b>O sistema avisou o que fazer?</b> Se a mensagem diz como corrigir (campo faltando, valor errado), siga a instrução: é erro de uso, não do sistema.</li><li><b>Backup:</b> Configurações › Backup na nuvem mostra o último backup e permite restaurar.</li><li><b>Suporte remoto</b> todos os dias das 07h às 23h40: WhatsApp ${esc(config.telefones)}.</li></ul><p class="muted" style="text-align:center;font-size:12px;margin-top:18px">© 2026 K'INFOR · Todos os direitos reservados</p>${rodapeKinfor()}`;
 definirBusca('Procurando algo?', () => {});
}
rota('ajuda', {nome:'Ajuda e treinamento', icone:'listagem', tipo:'custom', pai:null, tela:telaAjuda});
