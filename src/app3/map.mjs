// 3.0 · mapa do lote em SVG: contorno, tiros, pontos numerados, norte e escala. Norte para cima; só a guia seguindo
// pode girar (4.1, "rumo para cima"): os textos ficam sempre em pé.
// 3.1 (U03) · medidas como na 2.5, sem sobreposição: distância entre tiros (cota), intervalo entre pontos em cada
// trecho, área de cada ponto (célula exata) e, ao tocar num ponto, as distâncias dele aos vizinhos e à borda.
// Todo texto passa por um único verificador de espaço: o que não cabe sem cobrir ponto, número ou outro texto
// não é desenhado (nunca fica um em cima do outro).
import { esc, num, plural } from './format.mjs';

const NICE = [5, 10, 20, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000];
/** Fonte de cada classe de texto (igual ao styles.css). Medida no próprio aparelho quando há tela (qualquer fonte de
 * celular); sem tela (Node), estimativa conservadora pela largura média do caractere. */
// mesma família do CSS (--f): a medida dos rótulos bate com o que a tela desenha
const FAMILY = '"Inter","SF Pro Text","Segoe UI Variable","Segoe UI",Roboto,system-ui,-apple-system,sans-serif';
export const FONTS = { tid: `700 12px ${FAMILY}`, med: `700 12px ${FAMILY}`, ha: `600 12px ${FAMILY}`, sel: `700 14px ${FAMILY}` };
const CH = { tid: 7.6, med: 7.2, ha: 7.2, sel: 8 };
/** @typedef {(text:string, font:string) => {w:number, a:number, d:number}} Measure */
/** @type {Measure} */
const estimate = (text, font) => { const fs = parseFloat(font.split(' ')[1]), k = Object.keys(FONTS).find(c => FONTS[c] === font) || 'sel'; return { w: text.length * CH[k], a: fs * 0.95, d: fs * 0.3 }; };
const f1 = v => v.toFixed(1);

/** Espaço ocupado: círculos [x, y, r] e caixas [x0, y0, x1, y1]. */
/** @param {number} w @param {number} h @param {Measure} measure */
function space(w, h, measure) {
  const circles = [], boxes = [];
  const freeBox = ([a, b, c, d], m = 2) => a >= 4 && b >= 4 && c <= w - 4 && d <= h - 4
    && circles.every(([x, y, r]) => Math.hypot(x - Math.max(a, Math.min(x, c)), y - Math.max(b, Math.min(y, d))) > r + m)
    && boxes.every(([e, f, g, k]) => a >= g + m || c <= e - m || b >= k + m || d <= f - m);
  return { circles, boxes, freeBox,
    /** Primeira posição livre entre as candidatas [x, y, âncora]; ocupa e devolve a caixa, ou null. */
    place(cands, text, cls) {
      // 5.3 · tiro e medidas viram etiqueta: a caixa já inclui a margem da etiqueta (nada encosta nem sai da tela)
      const m = measure(text, FONTS[cls]), pad = cls === 'tid' || cls === 'med' ? 7 : 0, wd = m.w + 2;
      for (const [cx, y, anc] of cands) {
        const x = anc === 'start' ? cx + pad : anc === 'end' ? cx - pad : cx;
        const x0 = anc === 'start' ? x : anc === 'end' ? x - wd : x - wd / 2;
        const bx = /** @type {[number, number, number, number]} */ (pad ? [x0 - pad, y - 14, x0 + wd + pad, y + 6] : [x0, y - m.a - 1, x0 + wd, y + m.d + 1]);
        if (freeBox(bx)) { boxes.push(bx); return { x, y, anc, bx }; }
      }
      return null;
    },
    /** Linha desenhada: ocupa pontos ao longo dela (para nenhum texto cruzar a cota). */
    line(a, b, r = 2) { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6)); for (let i = 0; i <= n; i++) circles.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, r]); },
  };
}

/** Comprimentos acumulados e ponto a uma distância ao longo da linha. */
function along(line) {
  /** @type {number[]} */ const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const at = d => {
    const t = Math.max(0, Math.min(cum[cum.length - 1], d));
    let i = 1;
    while (i < cum.length - 1 && cum[i] < t) i++;
    const seg = cum[i] - cum[i - 1] || 1, u = (t - cum[i - 1]) / seg;
    return [line[i - 1][0] + u * (line[i][0] - line[i - 1][0]), line[i - 1][1] + u * (line[i][1] - line[i - 1][1])];
  };
  return { len: cum[cum.length - 1], at };
}
/** Ponto mais perto de p sobre a linha (metros). */
function nearestOn(line, [px, py]) {
  /** @type {{q:number[], d:number}|null} */ let best = null;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i], ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey;
    const t = L2 ? Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / L2)) : 0, q = [ax + t * ex, ay + t * ey], d = Math.hypot(px - q[0], py - q[1]);
    if (!best || d < best.d) best = { q, d };
  }
  return best;
}
const anchorFor = dx => (dx > 3 ? 'start' : dx < -3 ? 'end' : 'middle');
// 5.3 · rótulos de tiro e medidas em etiqueta (fundo arredondado do tamanho da caixa ocupada), legíveis sobre o lote,
// a grade ou o satélite
const PILL = /^(tid|med-t|med-p)/;
const text = (cls, p, s) => {
  const t = `<text class="${cls}" text-anchor="${p.anc}" x="${f1(p.x)}" y="${f1(p.y)}">${s}</text>`;
  if (!PILL.test(cls) || !p.bx) return t;
  const [a, b, c, d] = p.bx;
  return `<g class="pill ${cls.startsWith('tid') ? 'tid' : 'med'}"><rect x="${f1(a)}" y="${f1(b)}" width="${f1(c - a)}" height="${f1(d - b)}" rx="${f1((d - b) / 2)}"/>${t}</g>`;
};
/** Cota: linha com traços nas pontas. */
function cota(cls, a, b) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L * 5, ny = (b[0] - a[0]) / L * 5;
  return `<path class="${cls}" d="M${f1(a[0])},${f1(a[1])}L${f1(b[0])},${f1(b[1])}M${f1(a[0] - nx)},${f1(a[1] - ny)}L${f1(a[0] + nx)},${f1(a[1] + ny)}M${f1(b[0] - nx)},${f1(b[1] - ny)}L${f1(b[0] + nx)},${f1(b[1] + ny)}"/>`;
}

/** Marcação SVG do lote ajustada a w × h px. `small` = mapa do Plano/guia (sem medidas).
 * @param {any} field @param {any} sc @param {number} w @param {number} h
 * @param {{sat?:{detail:any, context?:any, credit:string}|null, pad?:number|{t:number,r:number,b:number,l:number}, small?:boolean, view?:{k:number,x:number,y:number}, selected?:string|null,
 *   pos?:{x:number,y:number,accuracyM:number}|null, others?:{field:any, sc:any}[], measures?:boolean, areas?:any, info?:any, reserve?:number[][], measure?:Measure, focus?:number[][]|null, to?:number[]|null, heading?:number|null, hiTrack?:string|null, ruler?:{a:number[],b:number[],m:number}|null, grid?:boolean, border?:any, under?:number, follow?:{k:number}|null, rot?:number, trackDir?:{a:number[],b:number[]}|null}} [opts] */
export function mapMarkup(field, sc, w, h, opts = {}) {
  const { sat = null, pad: pad0 = 28, small = false, selected = null, pos = null, others = [], measures = false, areas = null, info = null, reserve = [], measure = estimate, focus = null, to = null, heading = null, hiTrack = null, ruler = null, grid = true, border = null, under = 0, follow = null, rot: rot0 = 0, trackDir = null } = opts;
  let view = opts.view ?? { k: 1, x: 0, y: 0 };
  // `under`: faixa de baixo coberta pela folha que sobe sobre o mapa (3.11); o lote e a escala ficam acima dela
  const pad = { ...(typeof pad0 === 'number' ? { t: pad0, r: pad0, b: pad0, l: pad0 } : pad0) }; pad.b += under;
  // Outros lotes (bloco): levados ao referencial do lote atual pela diferença dos centroides UTM.
  const shift = o => [o.field.centroidUTM[0] - field.centroidUTM[0], o.field.centroidUTM[1] - field.centroidUTM[1]];
  const extra = others.map(o => ({ ...o, d: shift(o) }));
  // `focus`: enquadra só estes pontos (guia: posição e alvo), com folga mínima de 250 m; senão o lote (e o bloco)
  // 4.1 · guia seguindo quem anda: quadro em volta da posição (vê o alvo), com o zoom da pinça e, se pedido, girado
  const fol = follow && pos ? follow : null, rot = fol ? (((Number(rot0) || 0) % 360) + 360) % 360 : 0;
  // 4.10 · zoom em degraus (150, 225, 340… m): o mapa não "respira" a cada leitura enquanto a distância ao alvo cai
  const need = fol && pos ? Math.max(150, 1.1 * (to ? Math.hypot(to[0] - pos.x, to[1] - pos.y) : 0)) : 0;
  const half = need ? 150 * 1.5 ** Math.ceil(Math.log(need / 150) / Math.log(1.5) - 1e-9) : 0;
  const pts = fol && pos ? [[pos.x - half, pos.y - half], [pos.x + half, pos.y + half]] : focus?.length ? focus.flatMap(([x, y]) => [[x - 125, y - 125], [x + 125, y + 125]])
    : [...field.geom.flat(2), ...extra.flatMap(o => o.field.geom.flat(2).map(([x, y]) => [x + o.d[0], y + o.d[1]]))], xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const iw = Math.max(40, w - pad.l - pad.r), ih = Math.max(40, h - pad.t - pad.b);
  const k = Math.min(iw / (x1 - x0 || 1), ih / (y1 - y0 || 1));
  const ox = pad.l + (iw - k * (x1 - x0)) / 2, oy = pad.b + (ih - k * (y1 - y0)) / 2;
  // seguindo: a posição fica no meio da largura e a 60% da altura livre (mais mapa à frente de quem anda)
  const S = fol ? [w / 2, pad.t + 0.6 * (h - pad.t - pad.b)] : [0, 0];
  if (fol && pos) { const ax = ox + k * (pos.x - x0), ay = h - oy - k * (pos.y - y0); view = { k: fol.k, x: S[0] - ax * fol.k, y: S[1] - ay * fol.k }; }
  const XY0 = (x, y) => [view.x + view.k * (ox + k * (x - x0)), view.y + view.k * (h - oy - k * (y - y0))];
  const rc = Math.cos((rot * Math.PI) / 180), rs = -Math.sin((rot * Math.PI) / 180);
  const XY = !rot ? XY0 : (x, y) => { const [a, b] = XY0(x, y), dx = a - S[0], dy = b - S[1]; return [S[0] + dx * rc - dy * rs, S[1] + dx * rs + dy * rc]; };
  const P = ([x, y]) => XY(x, y).map(f1).join(',');
  const kk = k * view.k, sp = space(w, h - under, measure);
  let r = small ? 9.5 : 11.5;
  const numY = 4.2;
  for (const b of reserve) sp.boxes.push(b);
  // escala e norte ocupam o seu canto
  const target = (w * 0.3) / kk, len = NICE.filter(v => v <= target).at(-1) ?? NICE[0], L = len * kk;
  sp.boxes.push([6, h - 40 - under, 22 + Math.max(L, 48), h - 4 - under], [w - 34, 4, w - 4, 52]);

  let s0 = '';
  for (const o of extra) {
    const Q = ([x, y]) => P([x + o.d[0], y + o.d[1]]);
    s0 += `<path class="lot other" d="${o.field.geom.map(pg => pg.map(rg => `M${rg.map(Q).join('L')}Z`).join('')).join('')}" fill-rule="evenodd"/>`;
    if (o.sc) for (const u of o.sc.units) s0 += `<path class="track other" d="M${u.line.map(Q).join('L')}"/>`;
    if (o.sc) for (const q of o.sc.samples) { const [x, y] = XY(q.x + o.d[0], q.y + o.d[1]); s0 += `<circle class="opt" cx="${f1(x)}" cy="${f1(y)}" r="${small ? 4 : 5}"/>`; }
    const c = XY(o.d[0], o.d[1]); s0 += `<text class="oname" x="${f1(c[0])}" y="${f1(c[1])}">${o.field.code}</text>`;
  }
  const ring = field.geom.map(pg => pg.map(rg => `M${rg.map(P).join('L')}Z`).join('')).join('');
  let s = `<svg class="map-svg${sat ? ' sat-on' : ''}"${fol && pos ? ` data-sx="${f1(S[0])}" data-sy="${f1(S[1])}" data-kk="${(k * view.k).toFixed(5)}" data-rot="${rot}" data-px="${f1(pos.x)}" data-py="${f1(pos.y)}"` : ''} viewBox="0 0 ${w} ${h}" role="img" aria-label="Lote ${field.code}: ${sc ? `${plural(sc.samples.length, 'ponto', 'pontos')} em ${plural(sc.selected.length, 'tiro', 'tiros')}` : 'sem plano'}">`;
  // 3.2 (G1) · grade em METROS: cada quadrado tem o tamanho da barra de escala (ex.: 500 m), presa ao terreno (anda com o zoom)
  {
    const wx = sx => x0 + ((sx - view.x) / view.k - ox) / k, wy = sy => y0 + (h - oy - (sy - view.y) / view.k) / k;
    const ax = Math.floor(wx(0) / len) * len, bx = wx(w), ay = Math.floor(wy(h) / len) * len, by = wy(0);
    let g = '';
    if ((bx - ax) / len < 60 && (by - ay) / len < 60) {
      for (let gx = ax; gx <= bx; gx += len) { const X = XY(gx, 0)[0]; g += `M${f1(X)} 0V${h}`; }
      for (let gy = ay; gy <= by; gy += len) { const Y = XY(0, gy)[1]; g += `M0 ${f1(Y)}H${w}`; }
    }
    if (g && grid && !sat && !rot) s += `<path class="mgrid" d="${g}"/>`;
  }
  // 3.26 · fundo de satélite (opcional): entorno largo + lote nítido, presos ao terreno (andam com o zoom), embaixo de
  // tudo, e um véu verde-escuro da marca por cima da foto para pontos, linhas e textos saltarem
  if (sat) {
    if (rot) s += `<g transform="rotate(${-rot} ${f1(S[0])} ${f1(S[1])})">`;
    for (const [cls, img] of [['sat ctx', sat.context], ['sat', sat.detail]]) {
      if (!img) continue;
      const [a, b] = [XY0(img.local[0], img.local[3]), XY0(img.local[2], img.local[1])];
      s += `<image class="${cls}" href="${esc(img.href)}" x="${f1(a[0])}" y="${f1(a[1])}" width="${f1(b[0] - a[0])}" height="${f1(b[1] - a[1])}" preserveAspectRatio="none"/>`;
    }
    if (rot) s += '</g>';
    s += `<rect class="satveil" x="0" y="0" width="${w}" height="${h}"/>`;
    sp.boxes.push([w - 230, h - 20 - under, w, h - under]);
  }
  s += s0 + `<path class="lot" d="${ring}" fill-rule="evenodd"/>`;
  let top = '';
  if (sc) {
    const scr = new Map(sc.samples.map(p => [p.id, XY(p.x, p.y)]));
    // lote com pontos muito juntos nesta escala: círculo menor (nunca abaixo de 9 px; número continua com 12 px)
    const sp0 = [...scr.values()];
    let dmin = Infinity;
    for (let i = 0; i < sp0.length; i++) for (let j = i + 1; j < sp0.length; j++) dmin = Math.min(dmin, Math.hypot(sp0[i][0] - sp0[j][0], sp0[i][1] - sp0[j][1]));
    r = Math.max(2, Math.min(r, dmin / 2 - 1.5));
    for (const [, [x, y]] of scr) sp.circles.push([x, y, r + 1]);
    // área de cada ponto: contornos das células por baixo dos tiros
    if (areas && !small) s += `<g class="cells">${areas.cells.map(c => `<path d="${c.rings.map(rg => `M${rg.map(P).join('L')}Z`).join('')}"/>`).join('')}</g>`;
    for (const u of sc.units) s += `<path class="track${hiTrack ? (u.trackId === hiTrack ? ' hi' : ' lo') : ''}" d="M${u.line.map(P).join('L')}"/>`;
    // 4.5 · guia: setas no tiro em andamento, no sentido da caminhada (do 1º ao último ponto da rota), a cada ~90 px
    if (hiTrack && trackDir) {
      const dx = trackDir.b[0] - trackDir.a[0], dy = trackDir.b[1] - trackDir.a[1];
      let ch = '';
      for (const u of sc.units) if (u.trackId === hiTrack) for (let j = 1; j < u.line.length; j++) {
        const [x0, y0] = u.line[j - 1], [x1, y1] = u.line[j], fwd = (x1 - x0) * dx + (y1 - y0) * dy >= 0;
        const A = XY(...(fwd ? [x0, y0] : [x1, y1])), B = XY(...(fwd ? [x1, y1] : [x0, y0])), L = Math.hypot(B[0] - A[0], B[1] - A[1]);
        if (L < 60) continue;
        const ang = (Math.atan2(B[1] - A[1], B[0] - A[0]) * 180) / Math.PI;
        for (let t = 45; t < L - 30; t += 90) ch += `<path class="chev" transform="translate(${f1(A[0] + ((B[0] - A[0]) * t) / L)} ${f1(A[1] + ((B[1] - A[1]) * t) / L)}) rotate(${ang.toFixed(0)})" d="M-5 -6L3 0L-5 6"/>`;
      }
      s += ch;
    }
    // 3.12 · faixa invisível de toque sobre cada tiro (no mapa grande): tocar no tiro mostra o tiro inteiro
    if (!small) for (const u of sc.units) s += `<path class="thit" data-trk="${esc(u.trackId)}" d="M${u.line.map(P).join('L')}"/>`;
    // ponto tocado primeiro: as distâncias dele têm prioridade sobre os demais textos
    if (info && !small) top = tocado(info, XY, sp, r);
    // nome do tiro na ponta esquerda; se não couber, na direita (nunca sob um ponto)
    const ends = new Map();
    for (const u of sc.units) {
      const a = XY(...u.line[0]), b = XY(...u.line.at(-1)), [lf, rt] = a[0] <= b[0] ? [a, b] : [b, a], cur = ends.get(u.trackId);
      ends.set(u.trackId, { lf: !cur || lf[0] < cur.lf[0] ? lf : cur.lf, rt: !cur || rt[0] > cur.rt[0] ? rt : cur.rt });
    }
    let labels = '';
    for (const [id, { lf, rt }] of ends) {
      const p = sp.place([[lf[0] - 7, lf[1] + 4, 'end'], [rt[0] + 7, rt[1] + 4, 'start'], [lf[0] - 7, lf[1] - 8, 'end'], [lf[0] - 7, lf[1] + 16, 'end'], [rt[0] + 7, rt[1] - 8, 'start']], id, 'tid');
      if (p) labels += text(`tid${small ? ' sm' : ''}`, p, id);
    }
    if (measures && !small && !areas) labels += medidas(sc, XY, sp, [w / 2, h / 2], r);
    if (areas && !small) {
      for (const c of areas.cells) {
        const at = scr.get(c.id); if (!at) continue;
        const t = `${num(c.ha, 1)} ha`, d = r + 2, p = sp.place([[at[0], at[1] + r + 14, 'middle'], [at[0], at[1] - r - 5, 'middle'], [at[0] + d, at[1] - d, 'start'], [at[0] - d, at[1] - d, 'end'],
          [at[0] + d, at[1] + d + 9, 'start'], [at[0] - d, at[1] + d + 9, 'end'], [at[0] + r + 4, at[1] + 4, 'start'], [at[0] - r - 4, at[1] + 4, 'end']], t, 'ha');
        if (p) labels += text('ha', p, t);
      }
      // 3.5 · onde fica o maior vazio do lote: anel no lugar e linha até o ponto mais perto, com a distância
      if (areas.worstAt && areas.worstPt) {
        const [vx, vy] = XY(areas.worstAt[0], areas.worstAt[1]), [qx, qy] = XY(areas.worstPt.x, areas.worstPt.y), t = `maior vazio ${num(areas.worstGapM)} m`;
        s += `<path class="vz-l" d="M${f1(vx)},${f1(vy)}L${f1(qx)},${f1(qy)}"/><circle class="vz" cx="${f1(vx)}" cy="${f1(vy)}" r="9"/>`;
        const p = sp.place([[vx, vy - 14, 'middle'], [vx, vy + 24, 'middle'], [vx + 14, vy + 4, 'start'], [vx - 14, vy + 4, 'end']], t, 'ha');
        if (p) labels += text('vz-t', p, t);
      }
    }
    s += labels;
    for (const p of (selected ? [...sc.samples.filter(q=>q.id!==selected), ...sc.samples.filter(q=>q.id===selected)] : sc.samples)) {
      const [x, y] = scr.get(p.id);
      s += `<g class="pt${p.offTrack ? ' off' : ''}${p.id === selected ? ' sel' : ''}" data-pt="${p.id}"><circle cx="${f1(x)}" cy="${f1(y)}" r="${p.id === selected ? Math.max(r,p.number>=100?15:12) : r}"/>${r >= (p.number>=100?13:8.5) || p.id === selected ? `<text x="${f1(x)}" y="${f1(y + numY)}">${p.number ?? ''}</text>` : ''}</g>`;
    }
  }
  s += top;
  // 3.8 · bordadura: das pontas de cada tiro até a borda mais perto, com a distância (âmbar se dentro da bordadura)
  if (border && !small) {
    for (const e of border.ends) {
      if (!e.at) continue;
      const [ax, ay] = XY(e.x, e.y), [bx, by] = XY(e.at[0], e.at[1]), near = e.m < border.min, low = e.m < (border.low ?? 0), t = `${num(e.m)} m`;
      s += `<path class="bd-l${low ? ' low' : near ? ' near' : ''}" d="M${f1(ax)},${f1(ay)}L${f1(bx)},${f1(by)}"/>`;
      const p = sp.place([[(ax + bx) / 2, (ay + by) / 2 - 6, 'middle'], [(ax + bx) / 2 + 8, (ay + by) / 2 + 4, 'start'], [(ax + bx) / 2 - 8, (ay + by) / 2 + 4, 'end']], t, 'ha');
      // o ponto dentro da bordadura sempre mostra a distância (ao lado do ponto, se não couber no meio da linha)
      const q = p || (near ? { x: ax + r + 6, y: ay - r - 4, anc: 'start' } : null);
      if (q) s += text(`bd-t${low ? ' low' : near ? ' near' : ''}`, q, t);
    }
  }
  // 3.3 (G2) · régua: linha entre dois pontos tocados e a distância no meio (fundo do lote atrás do número)
  if (ruler) {
    const [a, b] = [XY(ruler.a[0], ruler.a[1]), XY(ruler.b[0], ruler.b[1])], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const label = num(ruler.m) + ' m', half = measure(label, FONTS.sel).w / 2 + 6;
    const tx = Math.max(half, Math.min(w - half, mx)), ty = Math.max(20, Math.min(h - under - 10, my - 8));
    s += `<path class="rul" d="M${f1(a[0])},${f1(a[1])}L${f1(b[0])},${f1(b[1])}"/><text class="rul-t" x="${f1(tx)}" y="${f1(ty)}" text-anchor="middle">${label}</text>`;
  }
  if (pos) {
    const [px, py] = XY(pos.x, pos.y), acc = Math.max(6, pos.accuracyM * kk);
    if (to) { const [tx, ty] = XY(to[0], to[1]); s += `<path class="togo" d="M${f1(px)},${f1(py)}L${f1(tx)},${f1(ty)}"/>`; }
    s += `<circle class="acc" cx="${f1(px)}" cy="${f1(py)}" r="${f1(acc)}"/>`;
    // para onde o celular aponta (bússola): cone curto à frente do ponto azul
    if (Number.isFinite(heading)) s += `<path class="cone" transform="translate(${f1(px)} ${f1(py)}) rotate(${(Number(heading) - rot).toFixed(0)})" d="M0 0L-11 -26A28 28 0 0 1 11 -26Z"/>`;
    s += `<circle class="me" cx="${f1(px)}" cy="${f1(py)}" r="7"/>`;
  }
  s += `<g class="scale" transform="translate(14 ${h - 14 - under})"><path d="M0 -6V0H${f1(L)}V-6M${(L/2).toFixed(1)} 0v-4"/><text x="0" y="-10">${num(len)} m</text></g>`;
  s += `<g class="north" transform="translate(${w - 18} 16)${rot ? ` rotate(${-rot} 0 22)` : ''}"><text x="0" y="8">N</text><path d="M0 14V30M-4 19L0 14L4 19"/></g>`;
  if (sat) s += `<text class="satcredit" x="${w - 8}" y="${h - 8 - under}">Imagem: ${esc(sat.credit)}</text>`;
  return s + '</svg>';
}

/** Cotas entre tiros vizinhos (uma por par) e intervalo de cada par de pontos no trecho, como na 2.5. */
function medidas(sc, XY, sp, center, r0) {
  let out = '';
  const tracks = sc.selected.filter(t => Number.isFinite(t.offsetM)).slice().sort((a, b) => a.offsetM - b.offsetM);
  for (let i = 1; i < tracks.length; i++) {
    const A = tracks[i - 1], B = tracks[i], dist = Math.abs(B.offsetM - A.offsetM), label = `${num(dist)} m`;
    const ua = sc.units.filter(u => u.trackId === A.id), ub = sc.units.filter(u => u.trackId === B.id);
    let done = false;
    for (const u of ua) {
      if (done) break;
      const g = along(u.line);
      for (const fr of [0.9, 0.1, 0.94, 0.06, 0.8, 0.2, 0.7, 0.3, 0.6, 0.4, 0.5, 1, 0]) {
        const a = g.at(g.len * fr);
        /** @type {{q:number[], d:number}|null} */ let q = null;
        for (const v of ub) { const n = nearestOn(v.line, /** @type {[number, number]} */ (a)); if (n && (!q || n.d < q.d)) q = n; }
        if (!q || Math.abs(q.d - dist) > Math.max(2, dist * 0.03)) continue;
        const pa = XY(...a), pb = XY(...q.q), L = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
        if (L < 24) continue;
        const inner = [pa[0] + (pb[0] - pa[0]) * 0.15, pa[1] + (pb[1] - pa[1]) * 0.15], inner2 = [pa[0] + (pb[0] - pa[0]) * 0.85, pa[1] + (pb[1] - pa[1]) * 0.85];
        if (!lineFree(sp, inner, inner2)) continue;
        const mx = (pa[0] + pb[0]) / 2, my = (pa[1] + pb[1]) / 2, ex = (pb[0] - pa[0]) / L, ey = (pb[1] - pa[1]) / L, cands = [];
        for (const off of [8, 20, 32, 44]) for (const sg of [1, -1]) { const dx = -ey * off * sg; cands.push([mx + dx, my + ex * off * sg + 4, anchorFor(dx)]); }
        const before = sp.boxes.length, p = sp.place(cands, label, 'med');
        if (!p) continue;
        sp.boxes.splice(before, 1); sp.line(inner, inner2); sp.boxes.push(p.bx);
        out += cota('cota-t', pa, pb) + text('med-t', p, label);
        done = true; break;
      }
    }
  }
  // intervalo de cada par de pontos; se menos da metade couber nesta escala, uma cota só (a do trecho mais central)
  const marks = [], pairs = [];
  for (const u of sc.units) {
    const list = sc.samples.filter(p => p.unitId === u.id && !p.offTrack && Number.isFinite(p.s)).sort((a, b) => a.s - b.s);
    const g = along(u.line);
    for (let i = 1; i < list.length; i++) pairs.push({ g, a: list[i - 1], b: list[i] });
  }
  const snap = { c: sp.circles.length, b: sp.boxes.length };
  for (const { g, a, b } of pairs) {
    const m = (a.s + b.s) / 2, o = XY(...g.at(m)), o2 = XY(...g.at(m + 1)), L = Math.hypot(o2[0] - o[0], o2[1] - o[1]) || 1;
    let nx = -(o2[1] - o[1]) / L, ny = (o2[0] - o[0]) / L;
    if (ny > 0) { nx = -nx; ny = -ny; } // primeiro acima do tiro
    const t = `${num(b.s - a.s)} m`, c = [];
    for (const off of [12, 20]) c.push([o[0] + nx * off, o[1] + ny * off + 4, 'middle'], [o[0] - nx * off, o[1] - ny * off + 4, 'middle']);
    const p = sp.place(c, t, 'med');
    if (p) marks.push(text('med-p', p, t));
  }
  if (pairs.length && marks.length >= pairs.length / 2) return out + marks.join('');
  sp.circles.length = snap.c; sp.boxes.length = snap.b;
  const cd = q => { const a = XY(q.a.x, q.a.y), b = XY(q.b.x, q.b.y); return Math.hypot((a[0] + b[0]) / 2 - center[0], (a[1] + b[1]) / 2 - center[1]); };
  const byCenter = pairs.slice().sort((p1, p2) => cd(p1) - cd(p2));
  for (const { a, b } of byCenter) {
    const pa = XY(a.x, a.y), pb = XY(b.x, b.y), L = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
    if (L < 40) continue;
    const ux = (pb[0] - pa[0]) / L, uy = (pb[1] - pa[1]) / L;
    for (const sg of [-1, 1]) {
      const nx = -uy * sg, ny = ux * sg;
      const off = 20, A = [pa[0] + nx * off, pa[1] + ny * off], B = [pb[0] + nx * off, pb[1] + ny * off];
      if (!lineFree(sp, A, B)) continue;
      const t = `${num(b.s - a.s)} m entre pontos`, mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, c = [];
      for (const d of [14, 26]) c.push([mx + nx * d, my + ny * d + 4, anchorFor(nx * d)]);
      for (const sh of [30, -30, 60, -60]) c.push([mx + nx * 14 + ux * sh, my + ny * 14 + uy * sh + 4, anchorFor(nx * 14)]);
      const p = sp.place(c, t, 'med');
      if (!p) continue;
      sp.line(A, B);
      return out + `<path class="cota-g" d="M${f1(pa[0] + nx * (r0 + 2))},${f1(pa[1] + ny * (r0 + 2))}L${f1(A[0] + nx * 4)},${f1(A[1] + ny * 4)}M${f1(pb[0] + nx * (r0 + 2))},${f1(pb[1] + ny * (r0 + 2))}L${f1(B[0] + nx * 4)},${f1(B[1] + ny * 4)}"/>`
        + cota('cota-p', A, B) + text('med-p', p, t);
    }
  }
  return out;
}
function lineFree(sp, a, b) {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
  for (let i = 0; i <= n; i++) {
    const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n;
    if (sp.circles.some(([cx, cy, rr]) => rr >= 8 && Math.hypot(cx - x, cy - y) < rr)) return false;
    if (sp.boxes.some(([e, f, g, k]) => x >= e && x <= g && y >= f && y <= k)) return false;
  }
  return true;
}

/** Ponto tocado: linha até o anterior e o próximo no tiro, até o mais perto de cada tiro vizinho e até a borda. */
function tocado(info, XY, sp, r) {
  const me = XY(info.x, info.y), parts = [];
  const add = (to, label, cls, isPoint = true) => {
    const b0 = XY(...to), L = Math.hypot(b0[0] - me[0], b0[1] - me[1]);
    if (L < 2 * r + 4) return;
    const ux = (b0[0] - me[0]) / L, uy = (b0[1] - me[1]) / L, a = [me[0] + ux * (r + 2), me[1] + uy * (r + 2)];
    const b = isPoint ? [b0[0] - ux * (r + 2), b0[1] - uy * (r + 2)] : b0;
    const cands = [];
    for (const t of [0.5, 0.65, 0.35, 0.8]) {
      const mx = a[0] + (b[0] - a[0]) * t, my = a[1] + (b[1] - a[1]) * t;
      for (const off of [10, 22, 34]) for (const sg of [1, -1]) { const dx = -uy * off * sg; cands.push([mx + dx, my + ux * off * sg + 4, anchorFor(dx)]); }
    }
    sp.line(a, b, 2);
    const p = sp.place(cands, label, 'sel');
    parts.push(`<path class="${cls}" d="M${f1(a[0])},${f1(a[1])}L${f1(b[0])},${f1(b[1])}"/>` + (p ? text('sel-l', p, label) : ''));
  };
  if (info.prev) add([info.prev.x, info.prev.y], `${num(info.prevM)} m`, 'sel-p');
  if (info.next) add([info.next.x, info.next.y], `${num(info.nextM)} m`, 'sel-p');
  for (const a of info.across || []) add([a.x, a.y], `${num(a.m)} m`, 'sel-t');
  if (info.edgeAt) add(info.edgeAt, `borda ${num(info.edgeM)} m`, 'sel-b', false);
  return parts.length ? `<g class="sel-m" aria-hidden="true">${parts.join('')}</g>` : '';
}
