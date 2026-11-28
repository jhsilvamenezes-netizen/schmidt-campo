// 3.0 · telas em HTML (sem estilo inline: CSP). Recebem dados prontos do planner; não calculam nada.
// 3.24 · aqui ficam só as peças comuns (ícones, medidas, selos, folha); cada aba tem o seu arquivo views-*.mjs.
import { esc, num, plural } from './format.mjs';

export const ICONS = {
  mapa: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
  plano: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  enviar: '<path d="M4 12l16-8-6 16-3-7z"/><path d="M11 13l9-9"/>',
  lotes: '<path d="M3 7l6-3 6 2 6-2v13l-6 3-6-2-6 2z"/><path d="M9 4l-1 16M15 6l1 16M3 13l18-1"/>',
  monitorar: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5" class="fill"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  mais: '<circle cx="5" cy="12" r="1.6" class="fill"/><circle cx="12" cy="12" r="1.6" class="fill"/><circle cx="19" cy="12" r="1.6" class="fill"/>',
};
/** 4.0-c · alça da folha (só aparece no design 4.0): toque alterna a altura; arrastar escolhe baixa, meia ou cheia. */
export const GRAB = '<button class="grabber" type="button" data-act="sheet-cycle" aria-label="Mudar a altura do painel"></button>';

/** 3.12 · cada medida é um botão: tocar abre a frase do glossário (rótulo sublinhado em pontos indica que explica). */
const metric = (label, value, term = label) => `<button class="m" data-term="${term}"><small>${label}</small> <b>${esc(value)}</b></button>`;
export const metrics = f => `<div class="m3">${metric('Entre tiros', f.entreTiros)}${metric('Entre pontos', f.entrePontos)}${metric('95% do lote', f.p95)}</div>`;
export const chip = (level, text) => `<span class="chip ${level}">${esc(text)}</span>`;

/** Selo do lote: alertas do motor (dados) ou "Sem alertas". */
export const sw = (act, label, on, hint = '') => `<button class="lrow" data-act="${act}" role="switch" aria-checked="${!!on}"><span><b>${label}</b>${hint ? `<small>${hint}</small>` : ''}</span><i class="tg" aria-hidden="true"></i></button>`;

export const sheet = (title, body) => `<div class="ov" data-close><section class="sheet menu" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="grab"></div><div class="row-sb"><h2 class="big md">${esc(title)}</h2><button class="close" data-close aria-label="Fechar">×</button></div>${body}</section></div>`;

export const menuBody = items => items.map(([id, label]) => `<button class="lnk" data-open="${id}">${esc(label)}</button>`).join('');

// 5.3 · identidade do lote, igual em todo lugar: área (1 casa), cultura (etiqueta com cor própria) e variedade, com a
// 2ª safra quando houver. O plano (pontos e tiros) fica numa coluna à direita, separado do que é do lote.
const CULT = { Soja: 'soja', Milho: 'milho', 'Algodão': 'algodao' };
export const cultTag = c => `<span class="ct ${CULT[c?.cultura] || 'nd'}">${esc(c?.cultura || 'a confirmar')}</span>`;
export const variety = c => esc(c?.variedade || 'Variedade a confirmar');
/** 2ª safra: completa no cartão do lote e em Dados; na lista, só a cultura (cabe numa linha a 360 px). */
export const second = (c, short = false) => {
  if (!c?.segundaSafra) return '';
  const first = c.segundaSafra.split(' ')[0], t = short && CULT[first] ? first : c.segundaSafra;
  return `<span class="ss">2ª safra: ${esc(t)}</span>`;
};
/** Linha de lote: código, área + cultura, variedade, e pontos/tiros à direita (ou "calculando"). */
export const lotRow = ({ code, ha, cult, plan, alerts = 0, on = false, attr }) => `<button class="li lotrow${on ? ' on' : ''}" ${attr} aria-pressed="${on}">`
  + `<span class="id">${esc(code)}</span><span class="x"><span class="l1"><b>${num(ha, 1)} ha</b>${cultTag(cult)}${alerts ? `<span class="chip alerta">${alerts === 1 ? '1 aviso' : `${alerts} avisos`}</span>` : ''}</span>`
  + `<small class="sub">${variety(cult)}${second(cult, true)}</small></span>`
  + `<span class="pl">${plan ? `<b>${plural(plan.pontos, 'ponto', 'pontos')}</b><small>${plural(plan.tiros, 'tiro', 'tiros')}</small>` : '<small class="sk">calculando…</small>'}</span></button>`;
