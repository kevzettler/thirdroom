/** Opt-in normal-app diagnostics. One writer per immutable series; counts publish rows atomically. */
export const CAPACITY = 18000;
export const STRIDE = 16;
export const CLIPS = ['Unknown','Fall2','Fall1','TurnLeft','TurnRight','Idle','StrafeLeft','StrafeRight','Walk','WalkBack','StrafeLeftRun','StrafeRightRun','Run','RunBack'];
const DATA_OFFSET = 192;
export const BYTES = DATA_OFFSET + CAPACITY * STRIDE * 8 * 2;
export function createAppReviewBuffer() { return new SharedArrayBuffer(BYTES); }
export function appReviewViews(buffer: SharedArrayBuffer) {
  if(buffer.byteLength!==BYTES) throw new Error('Invalid app review buffer');
  return {control:new Int32Array(buffer,0,16),data:new Float64Array(buffer,DATA_OFFSET)};
}
let views: ReturnType<typeof appReviewViews> | undefined;
let actor: 'game' | 'render';
export function attachAppReview(buffer: SharedArrayBuffer | undefined, owner: 'game' | 'render') {
  if(!buffer)return;views=appReviewViews(buffer);actor=owner;
  Atomics.store(views.control,owner==='game'?11:4,typeof window==='undefined'?1:0);
}
export function appReviewEnabled() {return views!==undefined;}
function beginRow(started: number, calls: number, tick: number, stale: boolean) {
  if(!views)return -1;
  const index=actor==='render'?0:1,count=Atomics.load(views.control,index);
  if(count>=CAPACITY){Atomics.or(views.control,3,1<<index);return -1;}
  const offset=(index*CAPACITY+count)*STRIDE;
  views.data[offset]=performance.timeOrigin+started;
  views.data[offset+1]=performance.now()-started;
  views.data[offset+2]=calls;views.data[offset+3]=tick;views.data[offset+4]=stale?1:0;
  return offset;
}
function publishRow() {if(views)Atomics.add(views.control,actor==='render'?0:1,1);}
export function recordAppRender(started:number,calls:number,stale:boolean,width:number,height:number,quality:number) {
  if(!views)return;
  const offset=beginRow(started,calls,Atomics.load(views.control,9),stale);if(offset<0)return;
  Atomics.store(views.control,5,width);Atomics.store(views.control,6,height);Atomics.store(views.control,7,quality);publishRow();
}
export function recordAppGame(started:number,tick:number,present:boolean,x:number,y:number,z:number,mixerTime:number,clip:number,weight:number,qx:number,qy:number,qz:number,qw:number) {
  if(!views)return;
  const offset=beginRow(started,0,tick,false);if(offset<0)return;
  views.data[offset+5]=x;views.data[offset+6]=y;views.data[offset+7]=z;views.data[offset+8]=mixerTime;
  views.data[offset+9]=clip;views.data[offset+10]=weight;
  views.data[offset+11]=qx;views.data[offset+12]=qy;views.data[offset+13]=qz;views.data[offset+14]=qw;views.data[offset+15]=present?1:0;
  Atomics.store(views.control,9,tick);publishRow();
}
export function readAppReview(buffer:SharedArrayBuffer,owner:'render'|'game',from:number,to:number) {
  const view=appReviewViews(buffer),index=owner==='render'?0:1,rows:number[][]=[];
  if(Atomics.load(view.control,3))throw new Error('App review history overflow; reload');
  const count=Atomics.load(view.control,index);
  for(let i=0;i<count;i++){
    const offset=(index*CAPACITY+i)*STRIDE,time=view.data[offset];
    if(time>=from&&time<=to)rows.push(Array.from(view.data.subarray(offset,offset+STRIDE)));
  }
  return rows;
}
export function latestAppGame(buffer:SharedArrayBuffer) {
  const view=appReviewViews(buffer),count=Atomics.load(view.control,1);
  return count ? view.data.subarray((CAPACITY+count-1)*STRIDE,(CAPACITY+count)*STRIDE) : undefined;
}
