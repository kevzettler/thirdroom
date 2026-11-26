import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { test } from 'node:test';
const require = createRequire(import.meta.url);
const ts = require('../../../Ambient/web/www/node_modules/typescript');
const source = await readFile(new URL('../../src/manifold/core/diagnostics/ReviewProbe.ts', import.meta.url),'utf8');
const compiled = ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
const probe = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
test('optional probe validates storage and publishes separate immutable actor histories',()=>{
  probe.recordReviewGameTick(performance.now(),1); // Disabled startup must be harmless.
  assert.throws(()=>probe.reviewViews(new SharedArrayBuffer(8)),/Invalid/);
  const buffer=probe.createReviewBuffer(), views=probe.reviewViews(buffer);
  probe.attachReviewBuffer(buffer,'game');
  probe.recordReviewGameTick(performance.now(),42);
  assert.equal(Atomics.load(views.control,1),1);
  assert.equal(Atomics.load(views.control,9),42);
  const game=probe.readReviewRows(buffer,'game',0,Infinity);
  assert.equal(game.length,1);assert.equal(game[0][3],42);assert.ok(game[0][1]>=0);
  probe.attachReviewBuffer(buffer,'render');
  probe.recordReviewRender(performance.now(),145,true,1000,439,2);
  const render=probe.readReviewRows(buffer,'render',0,Infinity);
  assert.equal(render.length,1);assert.deepEqual(render[0].slice(2),[145,42,1]);
  assert.equal(Atomics.load(views.control,5),1000);assert.equal(Atomics.load(views.control,6),439);
  assert.deepEqual(probe.readReviewRows(buffer,'game',0,Infinity),game);
  assert.deepEqual(probe.readReviewRows(buffer,'render',render[0][0]+1,Infinity),[]);
});
test('simulation stall is consumed once and records actual bounds',()=>{
  const buffer=probe.createReviewBuffer(),views=probe.reviewViews(buffer);
  probe.attachReviewBuffer(buffer,'game');Atomics.store(views.control,2,2);
  probe.beforeReviewGameTick();
  assert.equal(Atomics.load(views.control,2),0);assert.equal(Atomics.load(views.control,8),0);
  assert.ok(views.meta[1]-views.meta[0]>=1.9);
  const end=views.meta[1];probe.beforeReviewGameTick();assert.equal(views.meta[1],end);
});
test('full history fails explicitly instead of overwriting committed rows',()=>{
  const buffer=probe.createReviewBuffer(),views=probe.reviewViews(buffer);
  probe.attachReviewBuffer(buffer,'render');
  Atomics.store(views.control,0,probe.CAPACITY);
  probe.recordReviewRender(performance.now(),1,false,1000,439,2);
  assert.equal(Atomics.load(views.control,0),probe.CAPACITY);
  assert.throws(()=>probe.readReviewRows(buffer,'render',0,Infinity),/overflow/);
});
