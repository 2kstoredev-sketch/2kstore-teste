'use strict';
// Métricas da instalação — fundação da fase conectada (P23 da Política Padrão de Produtos).
// Retrato persistido e versionado desta instalação: produtos cadastrados, pedidos de hoje
// e faturamento de hoje e do mês, junto da identificação da instalação. É a métrica pronta
// que o painel da K'infor (fase 2) vai ler do backup/nuvem — o formato (formato: 1) já nasce
// preparado para plugar lá sem reescrever nada.
// Manutenção: recalculado a cada abertura de sessão e atualizado sozinho a cada gravação
// nas tabelas de produtos e vendas (gancho de tabelas do núcleo). Valores em centavos.

const METRICAS_CHAVE = '2kstore.metricas';
let metricasTimer = 0;

function metricasLerGravado() {
 try { const m = armazem.ler(METRICAS_CHAVE, null); return m && typeof m === 'object' ? m : null; } catch { return null; }
}
function metricasInstalacao() {
 const m = metricasLerGravado();
 if (m?.instalacao?.id) return m.instalacao;
 const r = () => Math.floor(Math.random() * 65536).toString(16).padStart(4, '0').toUpperCase();
 return {id:`K2I-${Date.now().toString(36).toUpperCase()}-${r()}${r()}`, criadaEm:new Date().toISOString()};
}
// Venda que entra na conta: a mesma régua da contabilidade — tudo que não foi cancelado.
const vendaContaMetrica = v => !!v && v.status !== 'cancelada';
function metricasRecalcular() {
 const dia = hoje(), mes = dia.slice(0, 7);
 const m = {formato:1, instalacao:metricasInstalacao(), atualizadoEm:new Date().toISOString(),
  produtosCadastrados:0, dia, pedidosHoje:0, faturamentoHoje:0, mes, pedidosMes:0, faturamentoMes:0};
 try {
  m.produtosCadastrados = tabela('produtos').todos().length;
  for (const v of tabela('vendas').todos()) {
   if (!vendaContaMetrica(v) || !v.data) continue;
   const d = CALC.diaLocal(v.data); if (!d) continue;
   if (d === dia) { m.pedidosHoje++; m.faturamentoHoje += v.total || 0; }
   if (d.slice(0, 7) === mes) { m.pedidosMes++; m.faturamentoMes += v.total || 0; }
  }
  armazem.gravar(METRICAS_CHAVE, m);
 } catch (e) { try { logErros.gravar('metricas', e.message, e.stack); } catch {} }
 return m;
}
// Retrato atual (recalcula se ainda não existir ou se o formato mudar).
const metricas = () => { const m = metricasLerGravado(); return m && m.formato === 1 && m.instalacao?.id ? m : metricasRecalcular(); };
// Ao vivo: qualquer gravação em produtos/vendas agenda um recálculo curto
// (o atraso junta rajadas — importações e migrações gravam centenas de registros de uma vez).
ganchosTabela.push((op, nome) => {
 if (nome !== 'produtos' && nome !== 'vendas') return;
 clearTimeout(metricasTimer);
 metricasTimer = setTimeout(() => { try { metricasRecalcular(); } catch {} }, 400);
});
// Virou o dia com o sistema aberto: ao voltar para a janela, o retrato se atualiza.
document.addEventListener('visibilitychange', () => {
 if (document.visibilityState !== 'visible') return;
 const m = metricasLerGravado();
 if (m && (m.dia !== hoje() || m.mes !== hoje().slice(0, 7))) try { metricasRecalcular(); } catch {}
});
try { metricasRecalcular(); } catch {}
