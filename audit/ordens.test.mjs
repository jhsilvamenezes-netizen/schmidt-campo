import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../src/app3/planner.mjs';
import { loadFields } from './lotes.mjs';

test('Regra antes de tiros, 51 × 5 × 12, com reabertura', async () => {
  let valid = 0, refused = 0, changed = 0;
  for (const [key, f] of Object.entries(await loadFields())) {
    for (const haPerPoint of [10,15,20,25,30]) {
      const base = {haPerPoint}, rec = P.recommend(f,base,5,false);
      // Sem recomendação para a nova densidade, a tela conserva a grade anterior validada.
      const cp = rec?.chosen?.params ?? {...P.recommend(f,{},5,false).chosen.params,haPerPoint};
      if (!rec?.chosen) {
        assert.equal(P.tryPlan(f,cp,null).error,undefined,key);
        console.log('grade anterior',key,haPerPoint);
      }
      for (let n=1;n<=12;n++) {
        const p = P.tracksPlan(f,base,cp,n);
        const r = P.tryPlan(f,JSON.parse(JSON.stringify(p)),null);
        if (r.error) {
          assert.match(r.error,/15 m|fora do lote|trecho sem amostra/);
          refused++; continue;
        }
        assert.equal(r.sc.params.haPerPoint,haPerPoint,key);
        assert.ok(r.sc.samples.length>=Math.ceil(f.areaOfficialHa/haPerPoint - 1e-9),key);
        assert.equal(P.planIssue(f,r.sc),null,key);
        changed += Number(r.sc.selected.length!==n);
        valid++;
      }
    }
  }
  console.log({valid,refused,changed});
  assert.equal(valid+refused,3060);
});
