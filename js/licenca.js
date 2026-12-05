'use strict';
// Licença assinada: o código é gerado pelo K’INFOR (painel KPixel) com a chave privada e conferido aqui com a chave pública (ECDSA P-256).
// Ele traz cliente, validade e os módulos contratados. Sem licença instalada o sistema roda em modo demonstração (todos os módulos liberados para teste).
// Limite honesto: o sistema roda no navegador, então um técnico que edite os arquivos pode burlar a trava. Ela protege contra o uso por engano e contra códigos forjados, não contra adulteração do código.
const LIC_PUBLICA = {"kty":"EC","x":"INmBOZjY_63HFwrwR9cD9_Nl1RrIcBrpQE6eMR91uZE","y":"ZNq8_wRwhz_a2L3r6pTtSVx9Wh_w-v5TgLSE9cwijOQ","crv":"P-256"};
const LIC_CHAVE = '2kstore.cfg.licenca';
let LICENCA = null; // {ok, cliente, cnpj, vence, modulos[], id, emitida, estacoes}
const b64u = {
 de: s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)),
 json: s => JSON.parse(new TextDecoder().decode(b64u.de(s)))
};
function licLerSemVerificar(codigo) { try { const [, p] = String(codigo).trim().split('.'); return b64u.json(p); } catch { return null; } }
async function licVerificar(codigo) {
 const partes = String(codigo || '').replace(/\s+/g, '').split('.');
 if (partes.length !== 3 || partes[0] !== 'K2L1') throw new ErroOperacao('Este não parece um código de licença do K’INFOR.', 'Copie o código inteiro, que começa com K2L1., sem espaços sobrando.');
 if (!crypto?.subtle) throw new ErroOperacao('Este navegador não consegue conferir a licença.', 'Abra o sistema no Chrome ou Edge atualizado.');
 const chave = await crypto.subtle.importKey('jwk', LIC_PUBLICA, {name:'ECDSA', namedCurve:'P-256'}, false, ['verify']);
 const ok = await crypto.subtle.verify({name:'ECDSA', hash:'SHA-256'}, chave, b64u.de(partes[2]), new TextEncoder().encode(partes[0] + '.' + partes[1]));
 if (!ok) throw new ErroOperacao('Código de licença inválido ou alterado.', 'Peça um novo código ao suporte K’INFOR.');
 return b64u.json(partes[1]);
}
function licAplicar(l) { LICENCA = l ? {ok:true, ...l} : null; if (l?.vence) config.licencaVence = l.vence; }
// Carrega a licença salva: usa os dados na hora (para o menu não piscar) e confere a assinatura em seguida.
async function licCarregar() {
 const cod = armazem.ler(LIC_CHAVE, {}).codigo; if (!cod) return;
 const rapido = licLerSemVerificar(cod); if (rapido) licAplicar(rapido);
 try { licAplicar(await licVerificar(cod)); } catch (e) { licAplicar(null); armazem.gravar(LIC_CHAVE, {}); orientar('licenca', 'A licença salva não passou na conferência e foi removida: ' + textoOperacao(e)); }
 if (typeof ir === 'function') ir();
}
const licDiasRestantes = () => LICENCA ? Math.round((Date.parse(LICENCA.vence) - Date.parse(hoje())) / 864e5) : null;
