'use strict';
// Balança: leitura do peso (pela ponte do ACBr ou pela porta serial do navegador), etiqueta de balança no PDV
// (código que começa com 2) e diagnóstico para o técnico. Configuração por estação: F12 › 30 (Configura balança).

const BAL_PADRAO = {metodo:'acbr', porta:'COM1', modelo:'Toledo', velocidade:'9600', bits:'8', paridade:'Nenhum', parada:'1', fluxo:'Nenhum', tempoMs:'3000'};
const balCfg = () => ({...BAL_PADRAO, ...armazem.ler('2kstore.pdv.balanca', {})});
const BAL_ESTADOS = {ok:'Peso estável', instavel:'Peso instável: espere a balança parar e leia de novo.', negativo:'Peso negativo: tire o peso e zere (tara) a balança.', sobrecarga:'Sobrecarga: o peso passou do limite da balança.', zero:'Balança sem peso.', tempo:'A balança não respondeu a tempo.', invalido:'Resposta da balança não reconhecida.'};
const balUltima = {bruto:'', estado:'', peso:0, em:null, metodo:''};

// Interpreta a resposta crua da balança (protocolos Toledo/Filizola/Urano e parecidos).
// Filizola manda IIIII (instável), NNNNN (negativo) e SSSSS (sobrecarga); a maioria manda o peso em 5 ou 6 dígitos (gramas) ou com ponto/vírgula.
function interpretarRespostaBalanca(texto) {
 const bruto = String(texto ?? ''), limpo = bruto.replace(/[\x00-\x1f\x7f]/g, ' ').trim();
 if (!limpo) return {estado:'tempo', peso:0, bruto};
 if (/I{3,}/i.test(limpo)) return {estado:'instavel', peso:0, bruto};
 if (/N{3,}/i.test(limpo) || /^-\s*\d/.test(limpo)) return {estado:'negativo', peso:0, bruto};
 if (/S{3,}/i.test(limpo)) return {estado:'sobrecarga', peso:0, bruto};
 const dec = limpo.match(/(\d{1,3})[.,](\d{1,3})/);
 let peso = null;
 if (dec) peso = Number(dec[1] + '.' + dec[2]);
 else { const d = limpo.match(/\d{4,7}/); if (d) peso = Number(d[0]) / 1000; }
 if (peso === null || !Number.isFinite(peso)) return {estado:'invalido', peso:0, bruto};
 return {estado:peso > 0 ? 'ok' : 'zero', peso:Math.round(peso * 1000) / 1000, bruto};
}
// O ACBrMonitor devolve "OK: 1,234". Valores negativos são códigos do ACBrBAL: -1 instável, -2 negativo, -9 tempo esgotado, -10 sobrepeso.
function interpretarRespostaAcbrBal(resposta) {
 const t = String(resposta ?? '').trim();
 if (/^ERRO/i.test(t)) return {estado:'invalido', peso:0, bruto:t, erro:t.replace(/^ERRO:\s*/i, '')};
 const m = t.match(/(-?\d+(?:[.,]\d+)?)/); if (!m) return {estado:'invalido', peso:0, bruto:t};
 const n = Number(m[1].replace(',', '.'));
 const codigos = {'-1':'instavel', '-2':'negativo', '-9':'tempo', '-10':'sobrecarga'};
 if (n < 0) return {estado:codigos[String(n)] ?? 'invalido', peso:0, bruto:t};
 return {estado:n > 0 ? 'ok' : 'zero', peso:Math.round(n * 1000) / 1000, bruto:t};
}

async function lerBalancaAcbr(c) {
 const j = await chamarPonte({acao:'balanca', tempoMs:Number(c.tempoMs) || 3000});
 return interpretarRespostaAcbrBal(j.resposta);
}
// Porta serial do navegador (Chrome/Edge). A porta escolhida uma vez fica lembrada pelo navegador e não pergunta de novo.
async function portaSerialBalanca(escolherOutra = false) {
 if (!navigator.serial) throw new ErroOperacao('Este navegador não acessa a porta serial.', 'Use o Chrome ou o Edge atualizado, ou troque o método para "Ponte ACBr" na configuração da balança.');
 if (!escolherOutra) { const ja = await navigator.serial.getPorts(); if (ja.length) return ja[0]; }
 return navigator.serial.requestPort();
}
async function lerBalancaSerial(c, escolherOutra = false) {
 const porta = await portaSerialBalanca(escolherOutra);
 await porta.open({baudRate:Number(c.velocidade), dataBits:Number(c.bits), stopBits:Number(c.parada), parity:{Nenhum:'none', Par:'even', 'Ímpar':'odd'}[c.paridade] ?? 'none', flowControl:c.fluxo === 'Hardware' ? 'hardware' : 'none'});
 let texto = '';
 try {
  const w = porta.writable.getWriter(); await w.write(new Uint8Array([5])); w.releaseLock(); // ENQ: pede o peso
  const rd = porta.readable.getReader(), fim = Date.now() + (Number(c.tempoMs) || 3000);
  try {
   while (Date.now() < fim) {
    const r = await Promise.race([rd.read(), new Promise(res => setTimeout(() => res({espera:true}), 400))]);
    if (r.done) break; if (r.espera) { if (texto) break; continue; }
    texto += new TextDecoder('latin1').decode(r.value);
    if (/[\x03\r\n]/.test(texto)) break;
   }
  } finally { await rd.cancel().catch(() => {}); rd.releaseLock(); }
 } finally { await porta.close().catch(() => {}); }
 return interpretarRespostaBalanca(texto);
}
// Lê uma vez e devolve {estado, peso, bruto}; não lança erro por peso instável (quem chama decide).
async function lerPesoBalancaDetalhe({escolherOutra = false} = {}) {
 const c = balCfg();
 const r = c.metodo === 'serial' ? await lerBalancaSerial(c, escolherOutra) : await lerBalancaAcbr(c);
 Object.assign(balUltima, r, {em:new Date(), metodo:c.metodo});
 return r;
}
// Usado na venda: tenta até 3 vezes enquanto o peso estiver instável.
async function lerPesoBalanca() {
 let r;
 for (let i = 0; i < 3; i++) {
  r = await lerPesoBalancaDetalhe();
  if (r.estado !== 'instavel') break;
  await new Promise(ok => setTimeout(ok, 600));
 }
 if (r.estado === 'ok') return r.peso;
 const dica = r.estado === 'tempo' || r.estado === 'invalido' ? 'Confira cabo, porta, velocidade e modelo em F12 › 30 (Configura balança) e use "Testar leitura".' : '';
 throw new ErroOperacao(r.erro || BAL_ESTADOS[r.estado] || 'Falha na leitura da balança.', dica);
}

// ---------- etiqueta de balança (EAN-13 que começa com 2) ----------
// Layout: 2 + código do produto (tamanho configurável, padrão 4) + valor (preço total em centavos ou peso em gramas) + dígito verificador.
function digitoEan13(doze) { let s = 0; for (let i = 0; i < 12; i++) s += Number(doze[i]) * (i % 2 ? 3 : 1); return (10 - (s % 10)) % 10; }
function lerEtiquetaBalanca(codigo, cfg = cfgLer('pdv')) {
 const t = String(codigo ?? '').trim();
 if (!/^2\d{12}$/.test(t)) return null;
 if (digitoEan13(t.slice(0, 12)) !== Number(t[12])) return {erro:'Dígito verificador da etiqueta não confere. Passe de novo ou digite o código.'};
 const tam = Math.min(6, Math.max(4, Number(cfg.codBalanca) > 0 && Number(cfg.codBalanca) <= 6 ? Number(cfg.codBalanca) : 4));
 const cod = Number(t.slice(1, 1 + tam)), valorTxt = t.slice(1 + tam, 12), valor = Number(valorTxt);
 const modo = cfg.calcTotal === 'Peso × preço' ? 'peso' : 'total';
 return {codigo:cod, valor, modo, tam};
}
function produtoDaEtiqueta(et) { return todosProdutos().find(p => p.ativo && p.flags?.balanca && Number(p.balancaCodigo) === et.codigo) ?? null; }
// Converte a etiqueta em {produto, qtd, preco} para lançar no PDV.
function itemDaEtiqueta(codigo) {
 const et = lerEtiquetaBalanca(codigo); if (!et) return null;
 if (et.erro) throw new ErroOperacao(et.erro);
 const p = produtoDaEtiqueta(et);
 if (!p) throw new ErroOperacao(`Etiqueta de balança com o código ${et.codigo}, mas nenhum produto ativo usa esse código de balança.`, 'Confira o "Código na balança" no cadastro do produto e o "Tamanho do código de balança" em Configurações › Ponto de venda › PDV › Periféricos.');
 const preco = precoAtual(p);
 if (et.modo === 'peso') return {produto:p, qtd:et.valor / 1000, preco, etiqueta:et};
 if (!(preco > 0)) throw new ErroOperacao(`${p.descricao} está sem preço de venda; não dá para calcular o peso da etiqueta.`);
 return {produto:p, qtd:Math.round(et.valor / preco * 1000) / 1000, preco, totalEtiqueta:et.valor, etiqueta:et};
}

// ---------- configuração e diagnóstico (F12 › 30) ----------
async function configBalancaPdv() {
 let parar = null;
 const linhaDiag = '<div class="linha" style="flex-wrap:wrap;gap:.5em"><button type="button" class="botao" id="blTesta">Testar leitura</button><button type="button" class="botao" id="blVivo">Peso ao vivo</button><button type="button" class="botao" id="blOutra" title="Só no método porta serial">Escolher outra porta</button></div>'
  + '<div id="blPainel" style="margin:.6em 0;padding:.6em;border:1px solid #8884;border-radius:8px"><div style="font-size:2em;font-weight:700" id="blPeso">— kg</div><div id="blEstado" class="mudo">Ainda não lido.</div><div class="mudo">Resposta crua: <code id="blBruto">—</code></div></div>'
  + '<div class="linha"><label style="flex:1">Testar etiqueta (código de barras que começa com 2)<input id="blEtq" inputmode="numeric" maxlength="13" autocomplete="off"></label></div><p class="mudo" id="blEtqRes"></p>';
 await configPdv({titulo:'Configurações da balança', chave:'2kstore.pdv.balanca', atual:balCfg(),
  aviso:'Ponte ACBr (recomendado): a balança é configurada no ACBrMonitor (aba Balança: modelo, porta e velocidade) e a 2kStore pede o peso pela ponte. Porta serial: o próprio Chrome/Edge fala com a balança; o Windows pergunta a porta só na primeira vez.',
  campos:[{n:'metodo', r:'Método de leitura', t:'sel', op:['acbr', 'serial'], rot:{acbr:'Ponte ACBr (recomendado)', serial:'Porta serial do navegador'}},
   {n:'modelo', r:'Modelo', t:'sel', op:['Toledo', 'Filizola', 'Urano', 'Elgin', 'Prix', 'Outra']}, {n:'porta', r:'Porta', t:'sel', op:['COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8']},
   {n:'velocidade', r:'Velocidade', t:'sel', op:['1200', '2400', '4800', '9600', '19200', '38400', '57600', '115200']}, {n:'bits', r:'Bits de dados', t:'sel', op:['7', '8']}, {n:'paridade', r:'Paridade', t:'sel', op:['Nenhum', 'Par', 'Ímpar']}, {n:'parada', r:'Bits de parada', t:'sel', op:['1', '2']}, {n:'fluxo', r:'Controle de fluxo', t:'sel', op:['Nenhum', 'Hardware']},
   {n:'tempoMs', r:'Tempo de espera (ms)', t:'sel', op:['1500', '3000', '5000', '8000']}],
  extra:linhaDiag,
  aoAbrir(d) {
   const q = s => d.querySelector(s);
   const salvarTemp = () => { const f = d.querySelector('form'), v = {...balCfg()}; for (const k of Object.keys(BAL_PADRAO)) if (f.elements[k]) v[k] = f.elements[k].value; armazem.gravar('2kstore.pdv.balanca', v); };
   const mostra = r => { q('#blPeso').textContent = r.estado === 'ok' || r.estado === 'zero' ? `${fmtNum(r.peso, 3)} kg` : '— kg'; q('#blEstado').textContent = BAL_ESTADOS[r.estado] ?? r.estado; q('#blBruto').textContent = JSON.stringify(r.bruto ?? '').slice(0, 80); };
   const falha = e => { q('#blEstado').textContent = e.message + (e.como ? ' ' + e.como : ''); };
   const ler = async outra => { salvarTemp(); q('#blEstado').textContent = 'Lendo…'; try { mostra(await lerPesoBalancaDetalhe({escolherOutra:outra})); } catch (e) { falha(e); } };
   q('#blTesta').onclick = () => ler(false);
   q('#blOutra').onclick = () => ler(true);
   q('#blVivo').onclick = () => {
    if (parar) { parar(); return; }
    let vivo = true; parar = () => { vivo = false; parar = null; q('#blVivo').textContent = 'Peso ao vivo'; };
    q('#blVivo').textContent = 'Parar';
    (async () => { while (vivo && d.open) { await ler(false); await new Promise(ok => setTimeout(ok, 700)); } if (parar) parar(); })();
   };
   q('#blEtq').addEventListener('input', () => {
    const v = q('#blEtq').value.replace(/\D/g, ''), res = q('#blEtqRes'); if (v.length < 13) { res.textContent = ''; return; }
    try { const it = itemDaEtiqueta(v); res.textContent = it ? `${it.produto.descricao}: ${fmtNum(it.qtd, 3)} kg × ${brl(it.preco)}${it.totalEtiqueta ? ` (etiqueta ${brl(it.totalEtiqueta)})` : ''}` : 'Não é etiqueta de balança (precisa começar com 2 e ter 13 números).'; }
    catch (e) { res.textContent = e.message + (e.como ? ' ' + e.como : ''); }
   });
   d.addEventListener('close', () => { if (parar) parar(); });
  }});
}
