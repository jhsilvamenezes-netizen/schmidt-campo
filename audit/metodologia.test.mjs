// 5.3 · validação da metodologia nos 51 lotes: propriedades que o método precisa respeitar sempre, independente de lote.
// Invariância (o plano não pode depender de onde o lote está nem de para onde o mapa aponta), limites teóricos (nenhum
// número pode ser melhor que o possível), regras do proprietário e consistência interna (pontos nos tiros e no lote).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadFields } from './lotes.mjs';
import * as P from '../src/app3/planner.mjs';
import { exactCoverage } from '../src/engine3/voronoi.mjs';

const fields = await loadFields(), keys = Object.keys(fields).sort();
const recs = Object.fromEntries(keys.map(k => [k, P.recommend(fields[k], {}, 5, false)]));
const sc0 = k => P.planInUse(fields[k], recs[k].chosen.params, null);
const move = (f, fn) => ({ ...f, geom: f.geom.map(poly => poly.map(ring => ring.map(fn))), referenceA: fn(f.referenceA), ...(f.referenceB ? { referenceB: fn(f.referenceB) } : {}) });
const inside = (geom, [x, y]) => geom.some(poly => poly.reduce((c, ring, i) => { let k = false; for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) { const [xa, ya] = ring[a], [xb, yb] = ring[b]; if ((ya > y) !== (yb > y) && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) k = !k; } return i === 0 ? k : c && !k; }, false));

test('invariância: mover o lote de lugar não muda nada (mesmos tiros, pontos e cobertura)', () => {
  for (const k of keys) {
    const f = fields[k], g = move(f, ([x, y]) => [x + 1234.5, y - 987.25]);
    const a = P.recommendBase(f, {}, 5, false), b = P.recommendBase(g, {}, 5, false);
    assert.equal(b.chosen.m.pontos, a.chosen.m.pontos, k); assert.equal(b.chosen.m.tiros, a.chosen.m.tiros, k);
    assert.ok(Math.abs(b.chosen.m.p95M - a.chosen.m.p95M) <= 0.02 * a.chosen.m.p95M + 1, `${k}: 95% ${a.chosen.m.p95M} → ${b.chosen.m.p95M}`);
  }
});

test('invariância: girar o lote junto com o rumo (13°) mantém as mesmas posições nos tiros', () => {
  // Exceção medida (27/11): a busca do 95% herdada da 2.x usa grade alinhada ao norte; onde ela age (RB8, RB9) girar o
  // mapa muda alguns pontos (maior vazio 4–10%). Em todos os outros lotes as posições têm de ser idênticas.
  const t = (13 * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  for (const k of keys) {
    const f = fields[k], g = { ...move(f, ([x, y]) => [x * c - y * s, x * s + y * c]), bearing: (((f.bearing - 13) % 360) + 360) % 360 };
    const a = P.planInUse(f, recs[k].chosen.params, null);
    // O rumo do app é axial (0–180°). Ao cruzar 0°, a normal inverte;
    // para girar a MESMA grade é preciso refletir a fase módulo passo.
    const raw = a.bearing - 13, flip = raw < 0, shape = recs[k].chosen.params;
    const phase = shape.trackPhaseM || 0, step = a.deltaM;
    const b = P.planInUse(g, { ...shape, bearingDeg: (raw + 180) % 180,
      trackPhaseM: flip ? ((step - phase) % step + step) % step : phase }, null);
    assert.equal(b.samples.length, a.samples.length, k); assert.equal(b.selected.length, a.selected.length, k);
    if (a.optimization?.accepted || b.optimization?.accepted || a.borderFix?.length || b.borderFix?.length) continue;
    for (const q of a.samples) {
      const x=q.x*c-q.y*s,y=q.x*s+q.y*c;
      assert.ok(b.samples.some(p=>Math.hypot(p.x-x,p.y-y)<0.1), `${k}: posições mudam ao girar`);
    }
  }
});

test('limite teórico: nenhum plano cobre melhor que o possível (n círculos precisam somar a área do lote)', () => {
  for (const k of keys) {
    const f = fields[k], sc = sc0(k), w = exactCoverage(f.geom, sc.samples).worstGapM, A = f.areaOfficialHa * 1e4;
    const piso = Math.sqrt(A / (Math.PI * sc.samples.length)) * 0.95; // 5% de folga: área publicada × desenho do KML
    assert.ok(w >= piso, `${k}: maior vazio ${w.toFixed(0)} m abaixo do piso teórico ${piso.toFixed(0)} m (erro de cálculo)`);
  }
});

test('regras do proprietário: mínimo de pontos, bordadura ≥ 15 m, todo tiro com ponto, barra 36,48 m, sem área descoberta', () => {
  for (const k of keys) {
    const f = fields[k], sc = sc0(k), p = recs[k].chosen.params, u = P.uncovered(f, sc);
    // RA9 e RB9 (exceções do proprietário, lotes pequenos e irregulares): os braços da meia-lua não são alcançados por
    // tiros retos no rumo; com 2 a 8 pontos a área fora do alcance fica em 0,6–5 ha (RA9) e 10,6–15,9 ha (RB9). O alerta
    // da Conferência é o correto ali; qualquer outro lote com esse alerta reprova.
    if (!/\|R[AB]9$/.test(k)) assert.ok(u.haBlind <= u.limitHa, `${k}: ${u.haBlind.toFixed(1)} ha a mais de ${u.limitM.toFixed(0)} m de um ponto (a Conferência alertaria)`);
    assert.ok(sc.samples.length >= sc.minPoints, `${k}: ${sc.samples.length} < ${sc.minPoints}`);
    assert.ok(P.borderStats(f, sc).minM >= 15 - 1e-6, `${k}: ponto a menos de 15 m da borda`);
    assert.ok(sc.trackRows.every(r => r.n > 0), `${k}: tiro sem ponto`);
    if (p.trackMode === 'espacamento') { const k2 = p.trackSpacingM / 36.48; assert.ok(Math.abs(k2 - Math.round(k2)) < 0.01, `${k}: espaçamento ${p.trackSpacingM} fora da barra`); }
  }
});

test('consistência: cada ponto no seu tiro e dentro do lote; números 1..n sem repetir; mesmo resultado ao repetir', () => {
  for (const k of keys) {
    const f = fields[k], sc = sc0(k), units = new Map(sc.units.map(u => [u.id, u]));
    for (const q of sc.samples) {
      const u = units.get(q.unitId); assert.ok(u, `${k} ${q.id}: sem tiro`);
      const [a, b] = [u.line[0], u.line.at(-1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (u.line.length === 2) { const d = Math.abs((b[0] - a[0]) * (a[1] - q.y) - (a[0] - q.x) * (b[1] - a[1])) / L; assert.ok(d < 0.05, `${k} ${q.id}: ${d.toFixed(2)} m fora da linha`); }
      assert.ok(inside(f.geom, [q.x, q.y]), `${k} ${q.id}: fora do lote`);
    }
    assert.deepStrictEqual(sc.samples.map(q => q.number).sort((x, y) => x - y), sc.samples.map((_, i) => i + 1), `${k}: numeração`);
    assert.deepStrictEqual(JSON.stringify(P.recommend(fields[k], {}, 5, false).chosen.params), JSON.stringify(recs[k].chosen.params), `${k}: não determinístico`);
  }
});

test('monotonia: regra mais densa nunca dá menos pontos (10 ha × 20 ha × 30 ha)', () => {
  for (const k of keys) {
    const n = [10, 20, 30].map(h => P.planInUse(fields[k], { ...recs[k].chosen.params, haPerPoint: h }, null).samples.length);
    assert.ok(n[0] >= n[1] && n[1] >= n[2], `${k}: ${n}`);
  }
});
