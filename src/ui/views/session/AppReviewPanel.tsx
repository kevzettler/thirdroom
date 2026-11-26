import { appReviewQuality } from "../../../engine/diagnostics/AppReviewQuality";
/** Opt-in telemetry over the normal SessionView and engine; no alternate boot/game path. */
import { useEffect, useRef, useState } from 'react';
import { useMainThreadContext } from '../../hooks/useMainThread';
import { appReviewViews, latestAppGame, readAppReview, CLIPS } from '../../../engine/diagnostics/AppReviewProbe';
import { getStats } from '../../../engine/stats/stats.main';
function summarize(values:number[]) {
  const sorted=values.slice().sort((a,b)=>a-b),total=values.reduce((a,b)=>a+b,0);
  return {count:values.length,samplesMs:values,p99:sorted[Math.min(sorted.length-1,Math.floor(sorted.length*.99))]??0,max:sorted[sorted.length-1]??0,callbackHz:total>0?values.length*1000/total:null,overTwoBudgets:values.filter(x=>x>1000/30).length};
}
function intervals(rows:number[][]){return rows.slice(1).map((row,i)=>row[0]-rows[i][0]);}
export function AppReviewPanel() {
  const ctx=useMainThreadContext(),buffer=ctx.appReviewBuffer;
  const [status,setStatus]=useState('Waiting for player and animation…'),[live,setLive]=useState(''),[ready,setReady]=useState(false),[running,setRunning]=useState(false),[tag,setTag]=useState('idle');
  const results=useRef<any[]>([]),warmAt=useRef(0),cancelled=useRef(false),active=useRef(false),timer=useRef<ReturnType<typeof setTimeout>>();
  const [resultText,setResultText]=useState('');
  useEffect(()=>{
    if(!buffer)return;
    const views=appReviewViews(buffer);
    const poll=setInterval(()=>{
      if(Atomics.load(views.control,3)){setReady(false);if(!active.current)setStatus("History full; export completed samples and reload before measuring again.");return;}
      const row=latestAppGame(buffer),stats=getStats(ctx),isReady=!!row&&row[15]===1&&row[8]>0&&Math.hypot(row[11],row[12],row[13],row[14])>.5&&Atomics.load(views.control,4)===1&&Atomics.load(views.control,11)===1;
      if(isReady&&!warmAt.current)warmAt.current=performance.now();
      const warmed=isReady&&performance.now()-warmAt.current>=10000;
      setReady(warmed);
      if(warmed&&!active.current&&!results.current.length)setStatus("Ready. Use V for third person, WASD to move, F8 idle / F9 movement sample.");
      setLive(`${Atomics.load(views.control,5)}×${Atomics.load(views.control,6)} px; quality ${Atomics.load(views.control,7)}; render worker ${Atomics.load(views.control,4)===1}; game worker ${Atomics.load(views.control,11)===1}\nPlayer ${row?.[15]===1?'present':'absent'}; position ${row?`${row[5].toFixed(2)}, ${row[6].toFixed(2)}, ${row[7].toFixed(2)}`:'waiting'}\nAnimation ${row?CLIPS[row[9]]:'waiting'}; mixer ${row?.[8].toFixed(2)??'n/a'}s; left-leg q ${row?`${row[11].toFixed(3)},${row[12].toFixed(3)},${row[13].toFixed(3)},${row[14].toFixed(3)}`:'waiting'}\n${stats.drawCalls} draw calls; instantaneous FPS ${stats.fps} (not a sample)`);
    },500);
    const invalidate=()=>{if(active.current)cancelled.current=true;};
    document.addEventListener('visibilitychange',invalidate);window.addEventListener('resize',invalidate);
    return()=>{clearInterval(poll);if(timer.current)clearTimeout(timer.current);document.removeEventListener('visibilitychange',invalidate);window.removeEventListener('resize',invalidate);};
  },[ctx,buffer]);
  function measure(scenario=tag){
    if(!buffer||!ready||active.current)return;
    const views=appReviewViews(buffer),width=Atomics.load(views.control,5),height=Atomics.load(views.control,6),quality=Atomics.load(views.control,7),from=performance.timeOrigin+performance.now();
    active.current=true;cancelled.current=false;setRunning(true);setStatus(`Measuring ${scenario} for 15s. WASD/V are normal game controls.`);
    timer.current=setTimeout(()=>{
      try{
        const to=performance.timeOrigin+performance.now();
        if(cancelled.current||document.hidden||Math.abs(to-from-15000)>500||width!==Atomics.load(views.control,5)||height!==Atomics.load(views.control,6)||quality!==Atomics.load(views.control,7))throw new Error('Sample changed visibility/dimensions/quality/duration; discarded');
        const render=readAppReview(buffer,'render',from,to),game=readAppReview(buffer,'game',from,to);
        if(render.length<2||game.length<2||render.some(r=>r[2]<=0)||game.some(r=>r[15]!==1))throw new Error('No complete active scene/player history');
        let distance=0;for(let i=1;i<game.length;i++)distance+=Math.hypot(game[i][5]-game[i-1][5],game[i][7]-game[i-1][7]);
        const clips=[...new Set(game.map(r=>CLIPS[r[9]]))],mixerAdvance=game[game.length-1][8]-game[0][8];
        const boneRanges=[11,12,13,14].map(c=>Math.max(...game.map(r=>r[c]))-Math.min(...game.map(r=>r[c])));
        if(scenario==='movement'&&(distance<0.5||!clips.some(c=>/Walk|Run|Strafe/.test(c))))throw new Error('Movement tag requires measured travel and a locomotion animation; discarded');
        const result={tag:scenario,seconds:(to-from)/1000,fromEpochMs:from,toEpochMs:to,dimensions:{width,height},quality,
          render:{frames:render.length,execution:summarize(intervals(render)),cpu:summarize(render.map(r=>r[1])),rawRows:render},
          game:{ticks:game.length,execution:summarize(intervals(game)),cpu:summarize(game.map(r=>r[1])),rawRows:game},
          player:{horizontalDistance:distance,clips,mixerAdvance,boneQuaternionRanges:boneRanges}};
        results.current.push(result);setResultText(JSON.stringify(results.current.map(r=>({tag:r.tag,dimensions:r.dimensions,frames:r.render.frames,callbackHz:r.render.execution.callbackHz,p99Ms:r.render.execution.p99,maxMs:r.render.execution.max,travel:r.player.horizontalDistance,clips:r.player.clips,boneRanges:r.player.boneQuaternionRanges})),null,2));
        setStatus('Sample complete. Display presentation remains unmeasured.');
      }catch(error){setStatus(String(error));}
      active.current=false;setRunning(false);
    },15000);
  }
  useEffect(()=>{const key=(event:KeyboardEvent)=>{if(event.key==='F8'||event.key==='F9'){event.preventDefault();measure(event.key==='F9'?'movement':'idle');}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[ready,tag,buffer]);
  function download(){
    if(!buffer)return;
    const views=appReviewViews(buffer),data={schemaVersion:1,entry:'thirdroom/index.html -> src/main.tsx -> SessionView -> src/engine/MainThread.ts',route:location.pathname,reviewQuality:appReviewQuality(true,location.search),reviewSearch:location.search,quality:ctx.quality,
      useOffscreenCanvas:ctx.useOffscreenCanvas,observedWorkers:{game:Atomics.load(views.control,11)===1,render:Atomics.load(views.control,4)===1},userAgent:navigator.userAgent,devicePixelRatio,
      clipCodes:CLIPS,bone:'mixamorig:LeftUpLeg',rowLayout:['epochStartMs','cpuMs','renderDrawCalls','gameTick','staleSnapshot','playerX','playerY','playerZ','mixerTime','clipCode','clipWeight','boneQx','boneQy','boneQz','boneQw','playerPresent'],measurement:'actual worker callback starts/CPU and normal player animation; not display presentation',results:results.current};
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='thirdroom-app-review-results.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <aside aria-label="Normal Third Room review" style={{position:'fixed',top:12,right:12,zIndex:9999,width:460,maxHeight:'80vh',overflow:'auto',background:'#101923ee',color:'#e3efff',font:'12px monospace',padding:12}}>
    <strong>Normal Third Room app review</strong><pre>{JSON.stringify(appReviewQuality(true,location.search))}</pre><pre>{live}</pre>
    <label>Sample scenario <select aria-label="Sample scenario" disabled={running} value={tag} onChange={e=>setTag(e.target.value)}><option value="idle">Idle</option><option value="movement">Movement + animation</option></select></label>
    <button style={{color:"white",background:"#334155",padding:6}} disabled={!ready||running} onClick={()=>measure()}>Sample 15s (F8 idle / F9 movement)</button><button style={{color:"white",background:"#334155",padding:6}} disabled={running||!results.current.length} onClick={download}>Export JSON</button>
    <p role="status">{status}{!ready?' Warming or waiting.':''}</p><pre>{resultText}</pre>
  </aside>;
}
