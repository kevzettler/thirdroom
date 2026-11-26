import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {test} from 'node:test';
const require=createRequire(import.meta.url),ts=require('../../../Ambient/web/www/node_modules/typescript');
async function load(name){const source=await readFile(new URL(`../../src/engine/diagnostics/${name}.ts`,import.meta.url),'utf8');const out=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;return import(`data:text/javascript;base64,${Buffer.from(out).toString('base64')}`);}
const probe=await load('AppReviewProbe'),{appReviewSize}=await load('AppReviewSize');
test('normal sizing ignores review parameters unless explicitly enabled',()=>{
 assert.deepEqual(appReviewSize(1440,788,false,'?reviewWidth=bad'),{width:1440,height:788});
 assert.deepEqual(appReviewSize(1440,788,true,''),{width:1440,height:788});
 assert.deepEqual(appReviewSize(1440,788,true,'?reviewWidth=2000&reviewHeight=878'),{width:2000,height:878});
 for(const search of ['?reviewWidth=2000','?reviewWidth=0&reviewHeight=878','?reviewWidth=2000.5&reviewHeight=878','?reviewWidth=9000&reviewHeight=878'])assert.throws(()=>appReviewSize(1440,788,true,search),/integers/);
});
test('actor publication retains player/animation payload and immutable committed rows',()=>{
 const buffer=probe.createAppReviewBuffer(),view=probe.appReviewViews(buffer);probe.attachAppReview(buffer,'game');
 probe.recordAppGame(performance.now(),42,true,1,2,3,4,8,.9,.1,.2,.3,.9);
 const row=probe.readAppReview(buffer,'game',0,Infinity)[0];assert.deepEqual(row.slice(3),[42,0,1,2,3,4,8,.9,.1,.2,.3,.9,1]);
 probe.recordAppGame(performance.now(),43,true,2,2,3,4.1,8,1,.2,.2,.3,.9);
 assert.deepEqual(probe.readAppReview(buffer,'game',0,Infinity)[0],row);
 probe.attachAppReview(buffer,'render');probe.recordAppRender(performance.now(),145,false,2000,878,2);
 assert.deepEqual(probe.readAppReview(buffer,'render',0,Infinity)[0].slice(2,5),[145,43,0]);
 assert.equal(Atomics.load(view.control,5),2000);assert.equal(Atomics.load(view.control,6),878);
});
test('capacity overflow cannot overwrite committed history',()=>{
 const buffer=probe.createAppReviewBuffer(),view=probe.appReviewViews(buffer);probe.attachAppReview(buffer,'render');Atomics.store(view.control,0,probe.CAPACITY);
 probe.recordAppRender(performance.now(),1,false,1440,788,2);assert.equal(Atomics.load(view.control,0),probe.CAPACITY);assert.throws(()=>probe.readAppReview(buffer,'render',0,Infinity),/overflow/);
});

test('quality ablations are opt-in and independently preserve unspecified features',async()=>{
 const {appReviewQuality}=await load('AppReviewQuality');
 assert.equal(appReviewQuality(false,'?reviewShadows=0&reviewMSAA=0&reviewPost=0'),undefined);
 assert.deepEqual(appReviewQuality(true,''),{shadows:true,msaa:true,postprocessing:true});
 assert.deepEqual(appReviewQuality(true,'?reviewShadows=0'),{shadows:false,msaa:true,postprocessing:true});
 assert.deepEqual(appReviewQuality(true,'?reviewMSAA=0'),{shadows:true,msaa:false,postprocessing:true});
 assert.deepEqual(appReviewQuality(true,'?reviewPost=0'),{shadows:true,msaa:true,postprocessing:false});
 assert.deepEqual(appReviewQuality(true,'?reviewShadows=0&reviewMSAA=0&reviewPost=0'),{shadows:false,msaa:false,postprocessing:false});
});
