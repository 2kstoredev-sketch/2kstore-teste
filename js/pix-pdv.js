'use strict';
// Pix no caixa: QR Code com o valor, chave e "copia e cola" na tela (o cliente escaneia e o banco já mostra o valor).
// Com o banco ligado (2K Service › Pix), a cobrança é do banco e a venda segue sozinha quando o pagamento cai.
// Sem banco, o QR sai da chave da loja (BR Code do Banco Central) e o operador confirma com Enter, como no KStore.
function cobrarPixPdv(f, valor) {
 return new Promise(async resolve => {
  const l = cfgLer('loja'), txid = `CX${caixaNumero?.() ?? 1}V${Date.now().toString(36).toUpperCase()}`.slice(0, 25);
  let cobranca = null, erroBanco = '', tm = null, fim = false;
  if (f.pixAuto) {
   try { const r = await svcChamar('/pix/cobrar', {corpo:{valor, descricao:`${l.fantasia || l.razao || 'Venda'} · caixa`, referencia:txid}, tempoMs:25000}); if (!r.ok) throw new Error(r.erro); cobranca = r; }
   catch (e) { erroBanco = e.message; }
  }
  let copia = cobranca?.copiaECola || '';
  if (!copia) { try { copia = PIX.copiaECola({chave:f.pixChave, tipo:f.pixTipo, nome:f.pixNome || l.razao || l.fantasia, cidade:f.pixCidade || l.cidade, valor, txid}); } catch (e) { alertaPdv('Pix', e.message + ' (Vendas › Formas de pagamento › ' + f.descricao + ' › aba Pix).'); resolve(null); return; } }
  const d = document.createElement('dialog'); d.className = 'pdv-dlg pix-dlg'; d.dataset.tema = el('pdv')?.dataset.tema || '';
  d.innerHTML = `<form method="dialog" novalidate><h2>Pix · ${brl(valor)}</h2>
   <div class="pix-corpo"><img class="pix-qr" src="${QR.png(copia, 560)}" alt="QR Code do Pix"><div class="pix-info">
    <div class="pix-valor">${brl(valor)}</div>${cobranca ? '' : `<div><small>Chave Pix (${esc(f.pixTipo || '')})</small><br><b>${esc(f.pixChave || '')}</b></div>`}
    <div><small>Recebedor</small><br>${esc(f.pixNome || l.razao || l.fantasia || '')}</div>
    <div><small>Pix copia e cola</small><textarea readonly rows="3">${esc(copia)}</textarea><button type="button" class="botao" id="pxCopiar">Copiar</button></div>
    <p class="pix-status" id="pxSt">${cobranca ? '⏳ Esperando o pagamento cair no banco…' : erroBanco ? `⚠ Banco fora do ar (${esc(erroBanco)}). Use o QR da chave e confirme no celular da loja.` : 'Confira no app do banco e confirme com Enter.'}</p></div></div>
   <div class="rodape"><button type="button" id="pxCancela">Cancelar (Esc)</button><button type="submit" class="primario" id="pxOk">${cobranca ? 'Confirmar sem o banco (Enter)' : 'Cliente pagou (Enter)'}</button></div></form>`;
  document.body.append(d);
  const sair = r => { if (fim) return; fim = true; clearTimeout(tm); try { d.close(); } catch {} d.remove(); if (!r && cobranca) svcChamar('/pix/cancelar/' + cobranca.id, {corpo:{}}).catch(() => {}); resolve(r); };
  d.querySelector('#pxCopiar').onclick = () => copiarTexto(copia, 'Pix copia e cola copiado.');
  d.querySelector('#pxCancela').onclick = () => sair(null); d.addEventListener('cancel', e => { e.preventDefault(); sair(null); });
  d.addEventListener('keydown', e => e.stopPropagation());
  d.querySelector('form').onsubmit = async e => { e.preventDefault();
   // Com cobrança do banco, confirmar "na mão" precisa de permissão (e fica na auditoria).
   if (cobranca && !(await liberar('pdv', 'Confirmar Pix sem a confirmação do banco', `${brl(valor)} · cobrança ${cobranca.id}`))) return;
   if (typeof auditar === 'function') auditar('venda', 'Pix confirmado pelo operador', `${brl(valor)}${cobranca ? ' · cobrança ' + cobranca.id + ' sem confirmação do banco' : ' · QR da chave ' + (f.pixChave || '')}`);
   sair({modo:cobranca ? 'banco-manual' : 'chave', txid, id:cobranca?.id || '', confirmado:'operador', em:new Date().toISOString()}); };
  if (cobranca) { const ver = async () => { if (fim) return; try { const s = await svcChamar('/pix/status/' + cobranca.id, {tempoMs:15000}); if (s.ok && s.pago) { d.querySelector('#pxSt').textContent = '✅ Pagamento confirmado pelo banco.'; setTimeout(() => sair({modo:'banco', txid, id:cobranca.id, confirmado:'banco', pagador:s.pagador || '', em:new Date().toISOString()}), 700); return; } if (s.erro) d.querySelector('#pxSt').textContent = '⚠ ' + s.erro; } catch { /* tenta de novo */ } tm = setTimeout(ver, 3000); }; tm = setTimeout(ver, 3000); }
  d.showModal(); d.querySelector('#pxOk').focus();
 });
}
