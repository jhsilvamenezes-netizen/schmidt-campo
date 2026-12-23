import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { build3 } from '../scripts/build-3.mjs';
await build3();
const dir = new URL('../build/3/', import.meta.url);
let badMotor = true;
const types={html:'text/html',js:'text/javascript',woff2:'font/woff2',png:'image/png',svg:'image/svg+xml',webmanifest:'application/manifest+json'};
const server = createServer(async(q,r)=>{
  try {
    const name=q.url==='/'?'index.html':q.url.slice(1).split('?')[0];
    r.setHeader('Content-Type',types[name.split('.').pop()]||'application/octet-stream');
    const b=await readFile(new URL(name,dir));
    r.end(name==='motor.js'&&badMotor?Buffer.concat([b,Buffer.from('\n// versão incompatível')]):b);
  }catch{r.statusCode=404;r.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const b=await chromium.launch(),url=`http://127.0.0.1:${server.address().port}/`;
try{
  // CDN misturado: o SW falha a instalação em vez de anunciar pronto.
  const c=await b.newContext({viewport:{width:390,height:844}}),p=await c.newPage();
  await p.goto(url); await p.waitForFunction(()=>document.documentElement.dataset.ready==='1');
  await p.waitForFunction(async()=>!(await navigator.serviceWorker.getRegistration())?.installing && !(await navigator.serviceWorker.getRegistration())?.active);
  assert.equal(await p.evaluate(()=>!!navigator.serviceWorker.controller),false);
  await c.close(); badMotor=false;
  const ctx=await b.newContext({viewport:{width:390,height:844}}), page=await ctx.newPage();
  await page.goto(url); await page.waitForFunction(()=>document.documentElement.dataset.ready==='1');
  await page.evaluate(()=>navigator.serviceWorker.ready); await page.reload();
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.click('[data-open="menu"]');await page.waitForSelector('[data-offline="pronto"]'); await page.keyboard.press('Escape');
  await page.click('[data-tab="lotes"]');await page.waitForSelector('[data-farm] .scale path');
  const scale=()=>page.evaluate(()=>{const el=document.querySelector('[data-farm] .scale');const m=Number(el.querySelector('text').textContent.replace(/[^0-9]/g,''));return el.querySelector('path').getBBox().width/m;});
  const before=await scale(); const box=await page.locator('[data-farm]').boundingBox();await page.mouse.move(box.x+box.width/2,box.y+100);await page.mouse.wheel(0,-120);
  await page.waitForFunction(()=>!!document.querySelector('[data-act="farm-fit"]'));
  const after=await scale();assert.ok(Math.abs(after/before-1.25)<0.015,'régua deve acompanhar zoom');
  await ctx.setOffline(true); await page.reload(); await page.waitForFunction(()=>document.documentElement.dataset.ready==='1');
  await page.click('[data-tab="plano"]');await page.fill('#ha','10');await page.dispatchEvent('#ha','change');
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('monitoramento.v03')).paramsByField[JSON.parse(localStorage.getItem('monitoramento.v03')).fieldKey]?.haPerPoint===10);
  await page.click('button.lot'); await page.click('[data-lot="Rio de Janeiro|RB9"]');
  for (const n of [25,30]) {
    await page.click('[data-tab="plano"]'); await page.click('[data-ha-set="'+n+'"]');
    await page.waitForFunction(()=>document.querySelector('.res')?.textContent.includes('Sem sugestão automática'));
    await page.reload(); await page.click('[data-tab="plano"]');
    await page.waitForFunction(()=>document.querySelector('.res')?.textContent.includes('Sem sugestão automática'));
    assert.equal(await page.inputValue('#ha'),String(n));
  }
  await ctx.close();
  console.log('5.4 · cache adulterado recusado, instalação íntegra, cálculo offline e escala calibrada após zoom');
}finally{await b.close(); server.close();}
