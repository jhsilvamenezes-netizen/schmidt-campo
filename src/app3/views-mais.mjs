// 3.24 · menu Mais e Arquivos em HTML (dados, cálculo, versões, cópia, lotes, fichas, vitrine). Sem DOM.
import { esc, num } from './format.mjs';
import { lotRow } from './views.mjs';

/** 5.0 · dados do lote só com o essencial: área, cultura e variedade (2ª safra quando houver), rumo e alertas reais. */
export function dadosBody(field, findings, cult) {
  const rows = [['Fazenda', field.farm], ['Área oficial', `${num(field.areaOfficialHa, 2)} ha`], ['Cultura', cult?.cultura || 'a confirmar'], ['Variedade', cult?.variedade || 'a confirmar'],
    ...(cult?.segundaSafra ? [['2ª safra', cult.segundaSafra]] : []), ['Rumo da planilha', Number.isFinite(field.bearing) ? `${num(field.bearing, 1)}°` : '—']];
  const alerts = findings.filter(x => x.level !== 'info');
  return `<dl class="dl">${rows.map(([k, val]) => `<dt>${k}</dt><dd>${esc(val)}</dd>`).join('')}</dl>
${alerts.map(x => `<p class="ck ${x.level}">${esc(x.message)}</p>`).join('')}`;
}

export const calculoBody = steps => steps.map(s => `<details class="ex"><summary>${esc(s.etapa)}</summary>${s.texto.map(t => `<p>${esc(t)}</p>`).join('')}</details>`).join('');

/** Todos os lotes: por fazenda, na mesma linha da aba Lotes (área, cultura, variedade; pontos e tiros); avisos só quando há. */
export const allLotsBody = rows => [...rows.reduce((m, r) => m.set(r.farm, [...(m.get(r.farm) || []), r]), new Map())]
  .map(([farm, rs]) => `<section class="card list"><h3 class="h">${esc(farm)}</h3>${rs.map(r => lotRow({ code: r.code, ha: r.ha, cult: r.cult, plan: r, alerts: r.alerts, attr: `data-lot="${esc(r.key)}"` })).join('')}</section>`).join('');

