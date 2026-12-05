'use strict';
// Central de erros: em qualquer tela (retaguarda, caixa, salão, delivery...) o usuário ou o técnico consegue ver e COPIAR o erro.
//  - Bug (falha do código): o aviso traz o botão "Copiar erro"; o texto vem pronto para colar na conversa com a Claude.
//  - Erro de operação (o usuário fez algo errado ou o ambiente não está pronto): o sistema explica o motivo e como corrigir; não vira bug.
// Atalho: Ctrl+Shift+E abre o painel de erros; no caixa, função 86.
const textoCopiaErro = e => dadosSistema() + '\n\n' + textoErro(e);
function copiarErroRegistro(reg) { copiarTexto(textoCopiaErro(reg), 'Erro copiado. Cole na conversa com a Claude (ou envie ao suporte).'); }
const MODULOS_VERSAO = {}; // preenchido por registrarModulo(), usado nos relatórios de erro e no rodapé
function registrarModulo(chave, nome, ver = versao) { MODULOS_VERSAO[chave] = {nome, versao:ver}; }
async function diagnosticoServico() {
 if (typeof svcLigado !== 'function' || !svcLigado()) return 'Serviço 2K: não configurado neste computador.';
 try { const r = await svcChamar('/diagnostico'); return `Serviço 2K: ${r.servico} · Node ${r.node}\n` + (r.erros.length ? r.erros.slice(-15).join('\n') : 'Sem erros recentes no serviço.'); }
 catch (e) { return 'Serviço 2K: não consegui consultar (' + e.message + ')'; }
}
function textoModulos() { const l = Object.entries(MODULOS_VERSAO); return l.length ? 'Módulos: ' + l.map(([, m]) => `${m.nome} ${m.versao}`).join(' · ') : ''; }
async function painelErros() {
 if (el('dlgErros')) return;
 const er = logErros.ler().slice(-20).reverse(), or = typeof agruparOrientacoes === 'function' ? agruparOrientacoes().slice(0, 8) : [];
 const d = document.createElement('dialog'); d.id = 'dlgErros'; d.className = 'pequeno'; d.style.cssText = 'width:min(760px,94vw);max-height:90vh';
 d.innerHTML = `<form method="dialog"><h2>Erros do sistema</h2><p class="muted">Versão ${esc(versao)} · ${esc(config.marca)} · ${esc(config.telefones)}. Se algo deu errado, copie o erro e envie para o suporte K’INFOR ou cole na conversa com a Claude.</p>
 <div style="max-height:46vh;overflow:auto">${er.length ? er.map((e, n) => `<div style="border-top:1px solid #8883;padding:8px 0"><b>${esc(e.id ?? '-')}</b> · ${esc(dataHoraBr(e.em))} · tela ${esc(e.tela ?? '')}${e.modulo ? ' · módulo ' + esc(e.modulo) : ''}<br><span style="white-space:pre-wrap">${esc(e.mensagem)}</span> <button type="button" data-c="${n}">Copiar</button></div>`).join('') : '<p class="vazio">Nenhum erro do sistema registrado. 🎉</p>'}
 ${or.length ? `<h3>Orientações recentes ao usuário</h3>${or.map(o => `<div style="border-top:1px solid #8883;padding:6px 0">${o.n}× ${esc(o.texto)}</div>`).join('')}` : ''}</div>
 <div class="rodape"><button type="button" id="ePedido" class="primario">Copiar tudo para a Claude</button><button type="button" id="eServ">Incluir erros do serviço 2K</button><button value="x">Fechar</button></div></form>`;
 document.body.append(d); abrirDialogo(d); d.addEventListener('close', () => d.remove());
 d.querySelectorAll('[data-c]').forEach(b => b.onclick = () => copiarErroRegistro(er[+b.dataset.c]));
 d.querySelector('#ePedido').onclick = async () => copiarTexto(pedidoParaIa() + '\n\n' + textoModulos(), 'Pronto: cole na conversa com a Claude.');
 d.querySelector('#eServ').onclick = async () => copiarTexto(pedidoParaIa() + '\n\n' + textoModulos() + '\n\n' + await diagnosticoServico(), 'Copiado com os erros do serviço 2K.');
}
addEventListener('keydown', e => { if (e.ctrlKey && e.shiftKey && (e.key === 'E' || e.key === 'e')) { e.preventDefault(); painelErros(); } }, true);
if (typeof FUNCOES_PDV !== 'undefined') FUNCOES_PDV.push([86, 'ERROS DO SISTEMA (COPIAR)', () => painelErros()]);
