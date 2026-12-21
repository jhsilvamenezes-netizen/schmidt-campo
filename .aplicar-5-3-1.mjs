import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const rep = (f, a, b) => { const s = fs.readFileSync(f, 'utf8'); if (!s.includes(a)) throw Error('nao achou: ' + a + ' em ' + f); fs.writeFileSync(f, s.replace(a, b)); };
rep('scripts/build-3.mjs', "export const APP_VERSION = '5.3.0';", "export const APP_VERSION = '5.3.1';");
rep('src/app3/planner.mjs', "export const ENGINE_LABEL = '5.3.0';", "export const ENGINE_LABEL = '5.3.1';");
execFileSync(process.execPath, ['scripts/build-3.mjs', '--root'], { stdio: 'inherit' });
const v = JSON.parse(fs.readFileSync('VERSAO.json', 'utf8'));
const h = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
v.entrega = '5.3.1'; v.data = '2026-12-21'; v.versaoDoApp = '5.3.1';
v.htmlSha256 = h('index.html'); v.workerSha256 = h('sw.js'); v.motorSha256 = h('motor.js');
const nota = '5.3.1: correções da auditoria independente — foco volta ao botão que abriu a janela e fica preso nela (Tab); alvos de toque de 44 px em "Roteiro sem GPS" e explicações; lote escolhido pela aba Lotes entra em Recentes; guarda dos 51 lotes e culturas no CI (contorno, área, lat/lon, cultura e variedade); acessibilidade confere alvos de 44 px e foco das janelas';
if (!v.incluidoNoRuntime.includes(nota)) v.incluidoNoRuntime.unshift(nota);
fs.writeFileSync('VERSAO.json', JSON.stringify(v, null, 2) + '\n');
console.log('5.3.1 aplicada: build e hashes atualizados');
