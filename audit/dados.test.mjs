// 5.3.1 · guarda dos dados que entram no app: 51 lotes (lotes.json) e cultura/variedade (culturas.json).
// Não julga se o dado está "certo" (isso é do proprietário); só impede que uma edição quebre o cadastro:
// chave/obrigatórios, contorno válido, área do desenho igual à área KML, lat/lon coerente com o centroide UTM e
// cultura/variedade preenchidas para os 51 lotes. Uma falha aqui pega erro de digitação antes do build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { geomArea, geomCentroid, validateGeom } from '../src/engine3/geometry.mjs';
import { lonLatToUtmSouth } from '../src/engine3/projection.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const dados = JSON.parse(await readFile(root + 'src/dados/lotes.json', 'utf8'));
const culturas = JSON.parse(await readFile(root + 'src/dados/culturas.json', 'utf8'));
const F = dados.fields, keys = Object.keys(F).sort();
const C = culturas.lotes;

test('51 lotes: chave, fazenda, código e campos obrigatórios', () => {
  assert.equal(keys.length, 51);
  const farms = new Set();
  for (const k of keys) {
    const f = F[k];
    assert.equal(k, `${f.farm}|${f.code}`, `chave ${k}`);
    assert.ok(['Bananal', 'Rio de Janeiro'].includes(f.farm), `${k}: fazenda`);
    assert.ok(f.code && typeof f.code === 'string', `${k}: código`);
    farms.add(f.farm);
    for (const campo of ['areaOfficialHa', 'areaKMLHa', 'bearing', 'bearingCalc', 'lat', 'lon', 'perimeterKm', 'dimLongM', 'dimShortM', 'variety', 'ref']) {
      assert.ok(f[campo] !== undefined && f[campo] !== null, `${k}: campo ${campo} vazio`);
    }
    assert.ok(f.areaOfficialHa > 0 && f.areaKMLHa > 0, `${k}: área`);
    assert.ok(Array.isArray(f.geom) && f.geom.length === f.polygonCount && f.geom.length > 0, `${k}: polígonos`);
    assert.ok(Array.isArray(f.referenceA) && f.referenceA.length === 2, `${k}: ponto A`);
  }
  assert.deepEqual([...farms].sort(), ['Bananal', 'Rio de Janeiro']);
});

test('geometria: contornos válidos, fechados, e área do desenho = área KML (até 0,2%)', () => {
  for (const k of keys) {
    const f = F[k];
    assert.deepEqual(validateGeom(f.geom), [], `${k}: contorno inválido`);
    for (const poly of f.geom) for (const ring of poly) {
      const [a, b] = [ring[0], ring.at(-1)];
      assert.ok(a[0] === b[0] && a[1] === b[1], `${k}: anel sem fechar`);
    }
    const area = geomArea(f.geom) / 1e4;
    assert.ok(Math.abs(area - f.areaKMLHa) / f.areaKMLHa <= 0.002, `${k}: área recalculada ${area.toFixed(2)} × KML ${f.areaKMLHa}`);
    const c = geomCentroid(f.geom);
    assert.ok(Math.hypot(c[0], c[1]) <= 2, `${k}: desenho longe do centroide (${c.map(v => v.toFixed(1))})`);
  }
});

test('lat/lon publicados = centroide UTM (EPSG:32723) e lotes não se repetem', () => {
  const vistos = new Map();
  for (const k of keys) {
    const f = F[k];
    const [E, N] = lonLatToUtmSouth(f.lon, f.lat);
    const d = Math.hypot(E - f.centroidUTM[0], N - f.centroidUTM[1]);
    assert.ok(d <= 1, `${k}: lat/lon a ${d.toFixed(2)} m do centroideUTM`);
    const geojson = JSON.stringify(f.geom);
    assert.ok(!vistos.has(geojson), `${k}: mesma geometria de ${vistos.get(geojson)}`);
    vistos.set(geojson, k);
  }
});

test('culturas: os 51 lotes têm cultura e variedade, com a fonte registrada', () => {
  assert.ok(typeof culturas.fonte === 'string' && culturas.fonte.length > 0, 'fonte vazia');
  assert.deepEqual(Object.keys(C).sort(), keys, 'culturas.json cobre exatamente os 51 lotes');
  for (const k of keys) {
    const c = C[k];
    assert.ok(['Soja', 'Algodão', 'Milho'].includes(c.cultura), `${k}: cultura inválida (${c.cultura})`);
    assert.ok(typeof c.variedade === 'string' && c.variedade.trim().length > 0, `${k}: variedade vazia`);
    if (c.cultura === 'Soja') assert.equal(c.variedade, F[k].variety, `${k}: soja com variedade diferente da de lotes.json`);
  }
});
