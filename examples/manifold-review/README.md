# Manifold review harness

Runs the actual extracted `src/manifold/Manifold.ts` API and its game/render workers with bundled `/gltf/BasketballCourt.glb`. This is a reference-engine isolation/performance investigation, not a matched Ambient benchmark.

From the outer `ambient-wingrivals-ruckus` checkout:

```sh
node thirdroom/examples/manifold-review/setup.mjs
node Ambient/web/www/node_modules/vite/bin/vite.js --config thirdroom/manifold-review.vite.config.mjs
```

The harness reuses the already-installed Ambient Vite tool (observations used Vite 4.4.2). Setup installs the isolated runtime dependency manifest/lock into `/private/tmp/manifold-review-deps`, with lifecycle scripts disabled. Set `MANIFOLD_REVIEW_DEPS` consistently for setup and Vite to choose a different directory. Main project dependencies and its yarn lock remain unchanged. Direct runtime dependencies match the checked-in yarn lock, including the Third Room Three.js fork and pinned bitECS/3D Tiles revisions. The harness has its own npm lock for transitive resolution; it is not a recreation of Third Room's entire historical dependency installation.

Open:

- `http://127.0.0.1:3001/examples/manifold-review/index.html?manifoldReview=1`
- `http://127.0.0.1:3001/examples/manifold-review/index.html?manifoldReview=1&scale=2`

Click Start Manifold, wait for world entry and the ten-second warm-up, then sample baseline or simulation stall. The stall sample occupies the simulation worker for two seconds starting approximately five seconds into a fifteen-second sample. It deliberately does not block the main or render worker. Export JSON retains both actor histories and exact stall bounds. Visibility, resize, duration, runtime errors and history overflow invalidate samples. The probe will not claim the dedicated-worker result on a main-thread renderer fallback.

Scale 1 retains the reference engine's native pixel-ratio behavior: a 1000×439 layout canvas produces a 1000×439 drawing buffer on the test Mac despite screen DPR 2. Scale 2 gives the engine a 2000×878 layout canvas, displayed at half CSS scale inside the same 1000×439 viewport; its drawing buffer is 2000×878. Aspect ratio and scene are unchanged. Do not use the scaled harness for input latency/coordinate-parity conclusions. Rendering resolution is verified in the UI; future exports also include worker-observed dimensions and actor flags (the first retained exports predate those additional metadata fields).

Auto quality selection is preserved and reported. Both retained runs selected High (enum value 2), which configures shadows, bloom/composer processing and requests 8-sample MSAA. Actual supported/clamped MSAA sample count was not queried. No localStorage setting was changed. No multiplayer server, signaling connection, microphone or XR session is needed for this offline scene.

The opt-in diagnostic hooks allocate a fixed shared history only when `manifoldReview=1`. Rows are appended by a single writer per actor and atomically published; committed rows are never overwritten. Array formatting, sorting and JSON export happen on the page after the sample, outside render measurement. The instrumentation has overhead and has not been calibrated against a trace without hooks. Normal engine paths still call no-op diagnostic functions when disabled.

Validation commands:

```sh
node --test thirdroom/examples/manifold-review/probe.test.mjs
node Ambient/web/www/node_modules/typescript/bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module ES2022 --lib ES2022,DOM thirdroom/src/manifold/core/diagnostics/ReviewProbe.ts
node Ambient/web/www/node_modules/vite/bin/vite.js build --config thirdroom/manifold-review.vite.config.mjs
python thirdroom/examples/manifold-review/summarize.py thirdroom/benchmarks/manifold-1000x439-2026-11-02.json thirdroom/benchmarks/manifold-2000x878-2026-11-02.json
```

The build compiles the harness and real game/render worker bundles; output is temporary. It does not run a full Third Room TypeScript or test-suite validation. Probe tests verify separate immutable histories, explicit overflow, and consuming/recording a simulation stall; the browser run verifies actual cross-worker isolation.

Boot repairs made in the extracted Manifold tree: stale `plugins/thirdroom` imports now reference the existing `plugins/world-loader`; nametag/interaction imports now reference the extracted `core`; the missing Matrix scripting bridge/common definitions were copied unchanged from `src/engine/matrix`. These repair module resolution, not rendering performance. Matrix integration and multiplayer are not validated by this offline test. The original basketball example still has its asset-name/loading-event issues; this review entry point uses the correctly cased bundled asset directly.

See [the measured results](../../benchmarks/README.md).
