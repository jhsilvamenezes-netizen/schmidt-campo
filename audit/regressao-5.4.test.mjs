import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as P from '../src/app3/planner.mjs';
import * as B from '../src/app3/blocks.mjs';
import { routeFor, guideModel, guideAlerts } from '../src/app3/monitor.mjs';
import { loadFields } from './lotes.mjs';
const F = await loadFields(), recs = JSON.parse(readFileSync(new URL('../index.html',import.meta.url),'utf8').match(/<script[^>]*id="recs-data"[^>]*>(.+?)<\/script>/s)[1]).recs;
const params = k => recs[k].chosen.params;
test('51 lotes e mudança de densidade em 612 planos: nunca abaixo do mínimo nem trecho vazio; só libera plano válido', () => {
  let cases=0, refused=0;
  for (const [k,f] of Object.entries(F)) {
    assert.equal(P.planIssue(f,P.planInUse(f,params(k),null)),null,k);
    for (let n=1;n<=12;n++) {
      const p=P.tracksPlan(f,{},params(k),n);
      for (const h of [10,15,20,25,30]) {
        const chosen={...p,haPerPoint:h};
        const sc=P.planInUse(f,chosen,null); cases++;
        assert.ok(sc.samples.length>=sc.minPoints,k+' '+n+' '+h);
        assert.equal(sc.longitudinal.emptyUnits.length,0,k);
        const r=P.tryPlan(f,chosen,null);
        if (r.error) { refused++; assert.match(r.error,/15 m|fora do lote/); }
        else assert.equal(P.planIssue(f,r.sc),null);
      }
    }
  }
  console.log({casos:cases,recusados:refused});
});
test('RB4: seis tiros, 10 ha/ponto, pelo menos 21 pontos',()=>{
  const k=Object.keys(F).find(k=>k.endsWith('|RB4')),f=F[k], p=P.tracksPlan(f,{},params(k),6);
  const sc=P.planInUse(f,{...p,haPerPoint:10},null);
  assert.equal(sc.selected.length,6); assert.ok(sc.samples.length>=21); assert.equal(P.planIssue(f,sc),null);
});
test('GPS fraco, posição filtrada divergente, moto e início pelo último ponto não confirmam percurso completo',()=>{
  const k='Bananal|BC1',f=F[k],sc=P.planInUse(f,params(k)),r=routeFor(sc,f,'T1',false),now=Date.now();
  const p=r.points[0],last=r.points.at(-1), at=(q,acc,extra={})=>({x:q.x,y:q.y,at:now,accuracyM:acc,...extra});
  const s={}; guideModel(r,sc,f,at(p,4),now,s);
  const weak=guideModel(r,sc,f,at(last,65),now,s);
  assert.equal(weak.state,'wait'); assert.equal(guideAlerts(weak,{}).effects.length,0);
  assert.notEqual(guideModel(r,sc,f,at(p,4,{rawX:p.x+50,rawY:p.y}),now,{}).state,'arrived');
  assert.equal(guideModel(r,sc,f,at(p,4,{speedMps:10}),now,{}).state,'stop');
  const fresh={}, m=guideModel(r,sc,f,at(last,4),now,fresh);
  assert.equal(m.progress.done,1);
  assert.ok(m.progress.done<r.nPoints);
  assert.doesNotMatch(m.title,/concluído/);
});
test('40 grupos: nenhuma opção liberada com margem inferior a 15 m, mínimo faltante ou trecho vazio',async()=>{
  const groups=[...new Map(Object.keys(F).flatMap(k=>B.blocksFor(F,k)).map(g=>[g.id,g])).values()]; assert.equal(groups.length,40);
  let ok=0, groupsOk=0;
  for(const g of groups) {
    let rec; try { rec=await B.prepareBlock(F,g,params); } catch(e) { assert.match(e.message,/Não foi encontrada grade comum/); continue; }
    let n=0;
    for(const a of rec.alternatives.filter(a=>!a.summary.coverageTradeoff)) {
      const r=a.record||rec;
      for(const k of g.members) { const {field,sc}=B.blockScenario(F,r,k); assert.equal(P.planIssue(field,sc),null,g.title+' '+k); }
      assert.ok(a.summary.borderM>=15); n++; ok++;
    }
    if(n) {groupsOk++; assert.equal(rec.alternatives.filter(a=>a.chosen).length,1);}
  }
  console.log({grupos:groups.length,gruposComOpcao:groupsOk,opcoesValidas:ok});
});
