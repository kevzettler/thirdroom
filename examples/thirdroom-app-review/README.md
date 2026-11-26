# Normal Third Room review

This instrumentation runs the normal application, not the extracted Manifold harness. Results and limitations are in ../../benchmarks/README.md.

## Local setup

Retained `dependencies/` and `backend-dependencies/` manifests and npm locks describe isolated installs used for capture. Install with `npm ci --ignore-scripts --legacy-peer-deps` in isolated copies at `/private/tmp/thirdroom-app-review-deps` and `/private/tmp/thirdroom-app-backend-deps`. These temporary installs may need recreation after host cleanup. App node_modules entries must resolve to the app dependency install; server/node_modules must resolve to the backend install. Preserve any existing dependency installation rather than replacing it blindly.

Backend capture used official Node 20.19.5 darwin-arm64 (archive SHA256 7459fb9961a84f726745d4b4f1fbe12cf8a6f7388e1568cd77f6c14cc39a9e53) and the node-datachannel 0.4.3 node-v115 darwin-arm64 release prebuild. Extract the matching official prebuild into node-datachannel, and rebuild only bcrypt under Node 20. Do not trigger node-datachannel's old source build under a newer Node ABI. Other platforms need their matching runtime/prebuild.

From repository root, use that Node executable with `--import /private/tmp/thirdroom-app-backend-deps/node_modules/tsx/dist/loader.mjs thirdroom/examples/thirdroom-app-review/start-backend.ts`. This binds the disposable backend to 127.0.0.1:3001. The launcher contains local-only review credentials; it creates an in-memory account, not a production account.

From thirdroom, run `node /private/tmp/thirdroom-app-review-deps/node_modules/vite/bin/vite.js --config thirdroom-app-review.vite.config.ts`. Open http://127.0.0.1:3000, log in with the launcher's account, and enter the normal basketball world. Add `?appReview=1` to the world URL. Optional `reviewWidth=2000&reviewHeight=878` fixes physical canvas size while fitting its CSS display. Keep High quality for reproduction. Resolve microphone permission before entry; voice was blocked during the retained tests.

Wait for the panel's warm-up, use V to verify third person, F8 for a 15-second idle sample and F9 plus normal WASD controls for movement. Stay visible and avoid resizing. Export before history fills (about 288 seconds); reload for fresh storage. Restore temporary browser settings and log out afterwards.

## Verification

From repository root:

```sh
node --test thirdroom/examples/thirdroom-app-review/probe.test.mjs
node Ambient/web/www/node_modules/typescript/bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module ES2022 --lib ES2022,DOM thirdroom/src/engine/diagnostics/AppReviewProbe.ts thirdroom/src/engine/diagnostics/AppReviewSize.ts
python3 thirdroom/examples/thirdroom-app-review/summarize.py thirdroom/benchmarks/thirdroom-app-1440x788-2026-11-02.json thirdroom/benchmarks/thirdroom-app-2000x878-2026-11-02.json
```

The normal-app production build uses the same review Vite config and writes to /private/tmp/thirdroom-app-review-dist. Callback instrumentation cannot prove compositor delivery or GPU execution time.

## Quality isolation

In review mode only, append `reviewShadows=0`, `reviewMSAA=0` and/or `reviewPost=0` to independently disable runtime shadows, composer-target multisampling and the postprocessing path. Omitted options preserve normal High settings. Direct rendering bypasses the composer target entirely, so its MSAA setting is not exercised in that case. Every export records selected settings and the query string. See ../../benchmarks/README.md for all retained cases and limits.

Validate the matched idle comparison with:

```sh
python3 thirdroom/examples/thirdroom-app-review/summarize-quality.py thirdroom/benchmarks/thirdroom-quality-*-2000x878-2026-11-16.json
```
