# ADR-021: Flip Rive textures from the redraw pass, not each target

## Status
Accepted, 2026-12-17. Amends the upstream Rive Qt Quick texture flip in
`cmake/RiveScheduling.cmake`.

## Context
The Plasma wallpaper rendered the eyes upside down while the browser console,
`tests/qml` and a plain `qmltestrunner` window stayed upright. The shared
`eyes-core.js` geometry was not involved: the Rive bridge composes its offscreen
eye texture into the item rect with a vertical flip chosen by
`rhi->isYUpInFramebuffer()`. That flag reports the framebuffer convention of the
swapchain, not the Y direction of the projection the render node actually draws
with.

Logged from the real plasmashell (OpenGL ES, NVIDIA), the wallpaper target gets

- `isYUpInFramebuffer() == true`
- `projection * (0, 0, 0, 1) = (-1, -1, *, *)`
- `projection * (0, 1, 0, 1) = (-1, -0.9986, *, *)`

so Y already decreases in NDC, and flipping again mirrors the eyes. A normal
window in the same process reports a negative Y step, which is why local tests
passed.

The important detail is that Qt Quick can visit the same render node several
times in one frame, once per render target. In the real Plasma session the
offscreen Rive buffer is redrawn in the wallpaper/redirect pass with a positive
Y step (`riveProjectionFlipsY == 0`), while the final swapchain pass uses a
negative Y step (`riveProjectionFlipsY == 1`). Only the redraw pass writes the
offscreen texture; the later pass merely samples it. Recomputing the flip from
the later pass therefore samples the buffer with the wrong orientation.

## Decision
`riveProjectionFlipsY(projection)` in the patched `riveqsgrhirendernode.h`
projects `(0, 0, 0, 1)` and `(0, 1, 0, 1)` through a render node's actual
`projectionMatrix()` and flips only when the projected Y step is negative.

The render node then keeps one rule:

- `texturetargetnode.cpp` uses `riveProjectionFlipsY(*m_projectionMatrix)` for
  its own blend pass, because that pass draws into the target it is given.
- `riveqsgrhirendernode.cpp` records the orientation in `m_textureFlipped` on
  the `eyesRedraw` pass and reuses that value for every composition pass. The
  final draw must not recompute it from its own projection or from
  `rhi->isYUpInFramebuffer()`.

The SMAA postprocess is unchanged. It renders its own intermediate textures and
keeps the upstream backend-driven flip; changing it to the redraw projection
broke layered and redirected GPU cases.

## Consequences
- Direct window targets keep the historical flip (Y step negative), so all
  existing GPU regressions and the browser/desktop shared output are unchanged.
- Layer, redirected and Plasma wallpaper targets stop being flipped.
- `tests/qml/tst_rive.qml` covers both shapes of the bug:
  `test_layered_scene_renders_upright` checks a layered host, and
  `test_shader_effect_source_scene_renders_upright` forces the same node into a
  ShaderEffectSource texture and the window with different projections. The
  latter fails if the redraw-pass orientation is not cached.
- The installer never overwrites the mapped plugin in place. While plasmashell
  is running, `packaging/install-user.sh` renames `libEyesRive.so` to
  `libEyesRive.so.retired` before `cmake --install`, then removes the retired
  inode. Truncating a mapped shared library raises SIGBUS in plasmashell's
  `QSGRenderThread` and takes the desktop down, as observed during this fix.
