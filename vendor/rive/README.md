# Rive runtime integration

Eyes uses actual Rive state machines and vector renderers, not a mathematical
port branded as an engine replacement. Both hosts consume `assets/eyes/eyes.riv`.

| Component | Version | License |
| --- | --- | --- |
| [Browser Canvas advanced runtime](https://github.com/rive-app/rive-wasm) | npm `@rive-app/canvas-advanced@2.47.0`, integrity in package-lock.json | MIT |
| [Qt Quick RHI bridge](https://github.com/basysKom/RiveQtQuickPlugin/tree/4e139e0d3ed7ca69f182feecfee5ae6b18c41c90) | `4e139e0d3ed7ca69f182feecfee5ae6b18c41c90` | LGPL-3.0-or-later |
| [Native animation runtime](https://github.com/rive-app/rive-runtime/tree/8a54c80a217d2cc651c4d52385ceb6090ff8c6f1) | bridge's supported pin `8a54c80a217d2cc651c4d52385ceb6090ff8c6f1` | MIT |

The native runtime is intentionally pinned to the bridge's version; it is not
claimed to support all features in the latest official runtime. Assets use
legacy numeric state-machine inputs, paths, gradients, clipping and timelines.
No Luau, custom GPU scripts, fonts, images, remote assets or view-model binding
are needed. Pure vector assets compile locally without script signing.

`cmake/Rive.cmake` downloads immutable archives with SHA-256 checks, builds only
the needed sources, and installs a separately replaceable `libEyesRive.so`.
Original source and license notices are retained. Our `desktop/rive-settings.h`
registers the upstream enum gadget with Qt 6. Our LGPL precision replacement
`cmake/rive-path-tail.cpp` triangulates unit-space paths at an adequate scale;
otherwise the bridge flattens or quantizes subtle eyelid curves before their
parent rig enlarges them. The rest of the upstream path implementation is
copied verbatim into the ignored build directory.

Input names are lowercase because the bridge lowercases QML property names
when connecting notifications. Interactive input and hover are disabled by the
wallpaper component. Native targets use the actual scene output dimensions,
including device pixel ratio, not a 560x340 texture enlarged to a desktop. GPU and browser tests execute the
real runtimes and check their resulting geometry / pixels.

The wallpaper supplies geometry coverage independent of Plasma's window
target. `cmake/RiveAntialiasing.cmake` generates an adapted
render node from the pinned LGPL source, with unambiguous replacement guards.
The offscreen colour, stencil and vector pipelines use the highest supported
sample count among 8, 4 and 2 (single sample on unsupported/Metal backends).
The final pipeline still matches Qt's actual output target. Final sampling is
linear and uses premultiplied source-over blending to avoid moving stair steps
and dark fringes. Path normalization uses 4096 units to retain curve detail
when enlarged. No downloaded source is modified.

The default native `Automatic` mode uses hardware MSAA alone at four or more
samples, avoiding three full-target SMAA passes and their textures. On lower
sample counts it adds SMAA. Explicit `SMAA` remains available for reference
captures. This small edge-filter trade-off was authorized for lower GPU cost;
output dimensions are unchanged (ADR-015). ADR-017 caps the sample count at four
(`EYES_RIVE_MAX_MSAA`, default 4; 2 and 8 are accepted), which still skips SMAA.

`cmake/RiveScheduling.cmake` adapts the pinned bridge for resident operation.
The build mirrors upstream files into an ignored adapter directory so all
translation units use the same adapted headers. The shared model explicitly
requests item updates; the bridge does not run its own animation loop or poll
inputs back into QML. Input values are initialized when a state machine is
attached. RHI `prepare()` submits vector passes on Qt's current command buffer
after preparing the current artboard, followed by SMAA and final composition.
Held frames reuse the vector texture while composition still updates opacity
and transforms. This removes the upstream extra offscreen frame and prevents
the last pose from remaining stale when model updates stop. See ADR-008.

`cmake/RiveBatching.cmake` groups consecutive source-over paths with identical
clip geometry into one render pass. Each path retains its own buffers and
draw call; the shared pass avoids resolving the full MSAA texture after every
small shape. Changes of clip start a fresh pass, and destination-reading blend
modes retain the original ping-pong path. ADR-014 retained output size, sample
count, gradients, SMAA and paint order; its DPR=2 captures of all 28 states
across five motion/fade conditions matched the previous renderer pixel for
pixel. ADR-015 adds the following geometry and quality policy.

ADR-015 adds triangle-mesh clipping during native path preparation. Generated
vertices retain their local paint coordinates, so gradients still use the same
GPU shaders. The shipped vector scene then paints in one multisample colour
pass, including its clear. Destination-reading B/intermediate colour surfaces
are allocated only when an active path needs them, with composition/SMAA
bindings refreshed on that transition. Image clipping retains the upstream
stencil path. With explicit SMAA retained for comparison, a 140-frame DPR=2
capture found at most a one-level 8-bit colour difference in 1,333 pixels out
of 437 million. Automatic-mode edge differences are measured separately in the
performance report. `eyes-geometry-test` checks coverage and paint transforms.

ADR-016 changes two further things. `cmake/RiveRuntime.cmake` writes a patched
copy of the runtime's header-only `blend_state_instance.hpp` into the build
directory and places it ahead of the downloaded MIT include path; blend
animations still advance and apply as before but no longer scan keyed callbacks,
which only matters for Rive events, and the shipped asset has none (a test
fails if one is reported). The downloaded runtime is not edited. The bridge's
clip triangulation is cached by the full clip stack (`cmake/rive-clip-cache.cpp`),
so each clipped highlight no longer re-triangulates its eye outline; actual-GPU
captures of all 28 states before and after were pixel identical for both
changes. The wallpaper scene also sizes the native target from the window's
effective device pixel ratio instead of the rounded screen ratio.

The GPU regression covers all 28 states at three fractional pixel
positions, requires most sampled columns to have intermediate coverage, and
limits the transition to two physical pixels. A fade regression checks that
alpha is applied once. No silhouette blur or glow is added.

`npm run desktop:hidpi:test` checks the native renderer with doubled pixel
density on X11 / XWayland. Its window fits the monitor so the window manager
does not crop it and invalidate screenshot coordinates. The offscreen Qt 6.12
backend's scaled capture was independently checked with a plain rectangle and
is unsuitable for this particular check.

The official Rive CLI and editor are separate authoring tools. This asset was
built with CLI 1.3.0, which supports unsigned local export via `--once`.
Normal Eyes builds use the checked-in asset. To
regenerate the asset, install it separately from Rive's official distribution
and run `EYES_RIVE_CLI=/path/to/rive npm run eyes:author`. This invokes only local
verify/build operations with analytics disabled, without login or upload.
Generated RML is in `build/rive/scene.rml`. Commit the resulting `.riv` and its
manifest together with shared source changes; `npm test` detects stale assets.

## Expression accessories

The shared asset also contains the font-free vector paths from
`EyesCore.accentDesigns`: brows, question mark, stars, alert
marks and small Z shapes. `getAccentStates` anchors them to each authored pose.
All five bases key every accessory transform and opacity so interrupted
expression changes fade cleanly. A separate `accents` input controls the whole
layer (on by default). It sits outside blink nodes, uses the same host clock,
and requires no fonts, images, additional dependency or QML decoration layer.
Reduced motion keeps the held cues; Canvas fallback uses those exact paths.

The active artboard omits the old activity badge paths. The authoring
script builds the pen, trail, stepping marks, connection, arrows and stars.
The Plasma layer requests a black eye matte through `glass`. Its GPU pass
retains Rive coverage and paints the material from the cached wallpaper.
The bridge derives the item viewport from the render pass projection because
an item-sized layer can differ from the host window in both dimensions.
