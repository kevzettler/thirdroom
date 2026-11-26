/** Opt-in review instrumentation. Normal startup does not allocate the shared buffer.
 * Single writer per append-only series; atomic counts publish completed immutable rows.
 * No ring overwrite: overflow invalidates the run instead of racing a reader.
 */
export const CAPACITY = 36000;
export const STRIDE = 5;
const CONTROL_BYTES = 64, META_BYTES = 128, DATA_OFFSET = CONTROL_BYTES + META_BYTES;
export const REVIEW_BYTES = DATA_OFFSET + 2 * CAPACITY * STRIDE * 8;
export function createReviewBuffer(): SharedArrayBuffer { return new SharedArrayBuffer(REVIEW_BYTES); }
export function reviewViews(buffer: SharedArrayBuffer) {
  if (buffer.byteLength !== REVIEW_BYTES) throw new Error('Invalid Manifold review buffer');
  return { control: new Int32Array(buffer, 0, 16), meta: new Float64Array(buffer, CONTROL_BYTES, 16), data: new Float64Array(buffer, DATA_OFFSET) };
}
let views: ReturnType<typeof reviewViews> | undefined;
let actor: 'game' | 'render';
export function attachReviewBuffer(buffer: SharedArrayBuffer | undefined, owner: 'game' | 'render') {
  if (!buffer) return;
  views = reviewViews(buffer); actor = owner;
  Atomics.store(views.control, owner === 'game' ? 11 : 4, typeof window === 'undefined' ? 1 : 0);
}
export function beforeReviewGameTick() {
  if (!views) return;
  const duration = Math.min(2000, Math.max(0, Atomics.exchange(views.control, 2, 0)));
  if (!duration) return;
  const started = performance.now();
  views.meta[0] = performance.timeOrigin + started;
  views.meta[1] = 0;
  Atomics.store(views.control, 8, 1);
  // Deliberately occupy the simulation actor: stronger than merely skipping a tick.
  while (performance.now() - started < duration) { /* benchmark-only CPU stall */ }
  views.meta[1] = performance.timeOrigin + performance.now();
  Atomics.store(views.control, 8, 0);
}
function append(started: number, cpu: number, calls: number, tick: number, stale: number) {
  if (!views) return;
  const index = actor === 'render' ? 0 : 1;
  const count = Atomics.load(views.control, index);
  if (count >= CAPACITY) { Atomics.or(views.control, 3, 1 << index); return; }
  const offset = (index * CAPACITY + count) * STRIDE;
  views.data[offset] = performance.timeOrigin + started;
  views.data[offset + 1] = cpu;
  views.data[offset + 2] = calls;
  views.data[offset + 3] = tick;
  views.data[offset + 4] = stale;
  Atomics.store(views.control, index, count + 1);
}
export function recordReviewGameTick(started: number, tick: number) {
  if (!views) return;
  Atomics.store(views.control, 9, tick);
  append(started, performance.now() - started, 0, tick, 0);
}
export function recordReviewRender(started: number, calls: number, stale: boolean, width: number, height: number, quality: number) {
  if (!views) return;
  Atomics.store(views.control, 5, width); Atomics.store(views.control, 6, height); Atomics.store(views.control, 7, quality);
  append(started, performance.now() - started, calls, Atomics.load(views.control, 9), stale ? 1 : 0);
}
export function readReviewRows(buffer: SharedArrayBuffer, owner: 'render' | 'game', from: number, to: number): number[][] {
  const current = reviewViews(buffer), index = owner === 'render' ? 0 : 1;
  if (Atomics.load(current.control, 3)) throw new Error('Review history overflow; reload before measuring');
  const count = Atomics.load(current.control, index), rows: number[][] = [];
  for (let i = 0; i < count; i++) {
    const offset = (index * CAPACITY + i) * STRIDE;
    const time = current.data[offset];
    if (time >= from && time <= to) rows.push(Array.from(current.data.subarray(offset, offset + STRIDE)));
  }
  return rows;
}
