# Third Room reference measurements

These exports and screenshots preserve the Manifold/Third Room comparison work used during Ambient's browser-worker investigation. They are reference measurements, not proof that Manifold guarantees 60 FPS or that Wing Rivals meets its acceptance gates.

The extracted Manifold harness and the normal Third Room application are distinct entry points. Compare physical drawing-buffer dimensions, effects, avatar/movement state and instrumentation before comparing results. Render callbacks do not establish compositor delivery, and short idle scenes do not establish multiplayer performance.

- `manifold-*`: extracted Manifold basketball scene, including simulation-stall isolation.
- `thirdroom-app-*`: normal application/avatar captures.
- `thirdroom-quality-*`: normal application quality/effects isolation.

Harness setup and validation remain in [Manifold review](../examples/manifold-review/README.md) and [Third Room app review](../examples/thirdroom-app-review/README.md). The isolated dependency manifests/locks and summarizers are retained. Temporary host dependency installs may need recreation. These tools are not required to run Wing Rivals.
