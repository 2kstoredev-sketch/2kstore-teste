'use strict';
// Recibo de venda, de NFC-e e de NF-e (fiscal ou não), com o valor por extenso, a logo da loja (ou da K'INFOR) e a assinatura K'INFOR.
// O modelo (A4, meia folha, bobina) vem de Configurações › Modelos de documentos e pode ser trocado na visualização.
function imprimirRecibo({valor, cliente = '', doc = '', referente, data, formas = []}) {
 abrirDocumento('recibo', {valor, cliente, doc, referente, data, formas});
}
function imprimirReciboVenda(v) {
 const n = v.notaId ? tabela('notasFiscais').porId(v.notaId) : null;
 imprimirRecibo({valor:v.total, cliente:v.clienteNome, doc:v.clienteDoc, referente:`venda nº ${v.numero}${n?.status === 'autorizada' ? ` (${n.modelo === 55 ? 'NF-e' : 'NFC-e'} nº ${n.numero})` : ''}`, data:v.data, formas:v.pagamentos});
}
function imprimirReciboNota(n) {
 if (!n) return;
 imprimirRecibo({valor:n.total, cliente:n.destinatario, doc:n.documento, referente:`${n.modelo === 55 ? 'NF-e' : 'NFC-e'} nº ${n.numero}, série ${n.serie}`, data:n.emissao, formas:n.pagamentos});
}
