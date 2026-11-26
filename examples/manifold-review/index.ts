import { readReviewRows, reviewViews } from '../../src/manifold/core/diagnostics/ReviewProbe';
const status = document.querySelector<HTMLElement>('#status')!;
const stats = document.querySelector<HTMLElement>('#stats')!;
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const scale = Number(new URLSearchParams(location.search).get('scale') ?? 1);
if (![1,2].includes(scale)) throw new Error('Use scale=1 or scale=2');
canvas.style.width = `${1000*scale}px`; canvas.style.height = `${439*scale}px`; canvas.style.transform = `scale(${1/scale})`;
const start = document.querySelector<HTMLButtonElement>('#start')!;
const baseline = document.querySelector<HTMLButtonElement>('#baseline')!;
const stall = document.querySelector<HTMLButtonElement>('#stall')!;
const exportButton = document.querySelector<HTMLButtonElement>('#export')!;
const results: any[] = [], errors: string[] = [];
let running = false, cancelled = false;
function fail(error: unknown) { const message=String(error); errors.push(message); status.textContent += `\nERROR: ${message}`; if(running)cancelled=true; }
window.addEventListener('error', event => fail(event.message));
window.addEventListener('unhandledrejection', event => fail(event.reason));
const NativeWorker = window.Worker;
const workerURLs: string[] = [];
window.Worker = class extends NativeWorker {
  constructor(url: string | URL, options?: WorkerOptions) {
    super(url, options); workerURLs.push(String(url));
    this.addEventListener('error', event=>fail(`Worker ${String(url)}: ${event.message}`));
  }
};
function summarize(values: number[]) {
  const sorted=values.slice().sort((a,b)=>a-b), total=values.reduce((a,b)=>a+b,0);
  return { count:values.length, samplesMs:values, average: values.length ? total/values.length : 0,
    p99:sorted[Math.min(sorted.length-1,Math.floor(sorted.length*.99))]??0,max:sorted[sorted.length-1]??0,
    overBudget:values.filter(x=>x>1000/60).length,overTwoBudgets:values.filter(x=>x>1000/30).length,
    callbackHz:total>0?values.length*1000/total:null };
}
function intervals(rows: number[][]) {return rows.slice(1).map((row,i)=>row[0]-rows[i][0]);}
start.onclick = async () => {
  start.disabled = true;
  try {
    if (!crossOriginIsolated || !new URLSearchParams(location.search).has('manifoldReview')) throw new Error('Open this page with ?manifoldReview=1 and isolation headers');
    status.textContent = 'Importing actual Manifold API…';
    const { createEngine } = await import('../../src/manifold/Manifold');
    status.textContent = 'Starting Manifold workers/modules…';
    const engine = await createEngine({ canvas });
    const { getStats } = await import('../../src/manifold/core/stats/stats.main');
    const buffer = engine.ctx.reviewBuffer;
    if (!buffer) throw new Error('Missing review buffer');
    const views=reviewViews(buffer);
    status.textContent = `Simulation=worker; render=${engine.ctx.useOffscreenCanvas ? 'worker + OffscreenCanvas' : 'MAIN THREAD fallback'}; quality=${engine.ctx.quality}; isolation=${crossOriginIsolated}\nLoading bundled BasketballCourt.glb…`;
    setInterval(() => {
      stats.textContent = JSON.stringify({ drawingBuffer:[canvas.width,canvas.height],css:[canvas.clientWidth,canvas.clientHeight],devicePixelRatio,
        simulationWorker:Atomics.load(views.control,11)===1,renderWorker:Atomics.load(views.control,4)===1,
        recordedRenderCallbacks:Atomics.load(views.control,0),recordedGameTicks:Atomics.load(views.control,1),
        simulationStalling:Atomics.load(views.control,8)===1,stats:getStats(engine.ctx) },null,2);
    },500);
    await engine.loadWorld({sceneUrl:'/gltf/BasketballCourt.glb'});
    await engine.enterWorld();
    status.textContent += '\nWorld entered; warming for 10s…';
    await new Promise(resolve=>setTimeout(resolve,10000));
    if(!engine.ctx.useOffscreenCanvas || Atomics.load(views.control,4)!==1 || Atomics.load(views.control,11)!==1) throw new Error('This test requires real independent game/render workers');
    status.textContent += '\nReady. Callback timing is not display presentation.';
    baseline.disabled=stall.disabled=false;
    function measure(withStall: boolean) {
      if(running)return;
      running=true;cancelled=false;baseline.disabled=stall.disabled=exportButton.disabled=true;
      const size=[canvas.width,canvas.height], from=performance.timeOrigin+performance.now();
      const initialErrors=errors.length;
      status.textContent=`Measuring 15s ${withStall?'with a 2s simulation CPU stall at +5s':'baseline'}…`;
      const stallTimer=withStall?setTimeout(()=>Atomics.store(views.control,2,2000),5000):undefined;
      setTimeout(()=>{
        try {
          const to=performance.timeOrigin+performance.now();
          if(cancelled || document.hidden || errors.length!==initialErrors || size[0]!==canvas.width || size[1]!==canvas.height || Math.abs(to-from-15000)>500) throw new Error('Sample visibility, duration, dimensions or errors changed; discarded');
          const render=readReviewRows(buffer!,'render',from,to), game=readReviewRows(buffer!,'game',from,to);
          if(render.length<2 || game.length<2 || render.some(row=>row[2]<=0)) throw new Error('No complete active scene history');
          const stallFrom=views.meta[0],stallTo=views.meta[1];
          if(withStall && !(stallFrom>=from && stallTo>stallFrom && stallTo<=to)) throw new Error('Stall was not observed inside the sample');
          const during=withStall?render.filter(row=>row[0]>=stallFrom && row[0]<=stallTo):[];
          const result={scenario:withStall?'simulation-cpu-stall-2000ms':'baseline',fromEpochMs:from,toEpochMs:to,seconds:(to-from)/1000,
            render:{frames:render.length,execution:summarize(intervals(render)),cpu:summarize(render.map(row=>row[1])),rawRows:render},
            simulation:{ticks:game.length,execution:summarize(intervals(game)),cpu:summarize(game.map(row=>row[1])),rawRows:game},
            stall:withStall?{fromEpochMs:stallFrom,toEpochMs:stallTo,actualMs:stallTo-stallFrom,renderFrames:during.length,simulationTickValues:[...new Set(during.map(row=>row[3]))],renderIntervals:summarize(intervals(during)),rawRows:during}:undefined};
          results.push(result);
          document.querySelector<HTMLElement>('#results')!.textContent=JSON.stringify(results.map(r=>({scenario:r.scenario,frames:r.render.frames,callbackHz:r.render.execution.callbackHz,p99Ms:r.render.execution.p99,maxMs:r.render.execution.max,cpuP99Ms:r.render.cpu.p99,gameTicks:r.simulation.ticks,stallMs:r.stall?.actualMs,renderFramesDuringStall:r.stall?.renderFrames,simulationTicksDuringStall:r.stall?.simulationTickValues})),null,2);
          status.textContent='Sample complete; allow 5s recovery. Presentation remains unmeasured.';
        } catch(error) {fail(error);}
        running=false;if(stallTimer!==undefined)clearTimeout(stallTimer);Atomics.store(views.control,2,0);
        exportButton.disabled=!results.length;setTimeout(()=>{baseline.disabled=stall.disabled=false;},5000);
      },15000);
    }
    baseline.onclick=()=>measure(false);stall.onclick=()=>measure(true);
    exportButton.onclick=()=>{
      const data={schemaVersion:1,engine:'actual-extracted-manifold',asset:'/gltf/BasketballCourt.glb',useOffscreenCanvas:engine.ctx.useOffscreenCanvas,workers:workerURLs,quality:engine.ctx.quality,
        observedWorkers:{game:Atomics.load(views.control,11)===1,render:Atomics.load(views.control,4)===1},observedRenderer:{width:Atomics.load(views.control,5),height:Atomics.load(views.control,6),quality:Atomics.load(views.control,7)},
        dimensions:{width:canvas.width,height:canvas.height},cssLayout:{width:canvas.clientWidth,height:canvas.clientHeight,displayScale:1/scale},devicePixelRatio,userAgent:navigator.userAgent,errors,
        rowLayout:['epochStartMs','callbackCpuMs','drawCalls (render only)','simulationTick','staleSnapshot (render only)'],
        measurement:'actor callback starts/CPU, not compositor or presentation; opt-in preallocated SAB probe',results};
      const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='manifold-review-results.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
    document.addEventListener('visibilitychange',()=>{if(running)cancelled=true;});
    window.addEventListener('resize',()=>{if(running)cancelled=true;});
    window.addEventListener('pagehide',()=>engine.dispose(),{once:true});
  } catch(error) {fail(error);}
};
