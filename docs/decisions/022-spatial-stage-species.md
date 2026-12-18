# ADR-022：各工作状态独立空间物种与情绪环境层

- 状态：已接受（阶段 1 浏览器原型完成；阶段 2 Plasma/Rive 同步待确认）
- 日期：2026-12-18

## 背景

在 `9db08be` 中，工作舞台将全部 20 种工作状态统一套入 `card(...)` 矩形分页窗格模板，导致听任务、等回应、遇阻、连接 MCP、创建、完成等状态也挂载 2–3 个矩形小窗。遮住标签后辨识度严重下降，整体显得公式化。

## 决策

1. **严格限制窗口/页面容器**：
   - 仅 `running`（`terminal`）保留悬浮立体分页终端三联窗，作为窗口类标杆。
   - 仅 `reading`（`folio`）与 `reviewing`（`lightbox`）允许使用无标签、无按钮的轻磨砂玻璃页（标记 `sheet: true`）。
   - 其余 17 种工作状态与 7 种情绪环境层禁止使用矩形窗框或共享卡片外壳，各自使用独立的 2.5D 空间物种（`scores` 中 20 个 `species` 两两不同）。
2. **统一光学语法与浅底保色相**：
   - 所有物种共享同一套 2.5D 轻磨砂玻璃、纤细光学线、紫晶基底与场景光色（青、金、珊瑚红、薄荷绿、淡紫、玫粉、桃粉）。
   - `ink(c, night)` 在浅色背景上采用保色相的宝石加深曲线（不再与深靛色混合），避免金色、玫粉和桃色发灰发泥。
3. **眼内绝对纯净与独立平面**：
   - 舞台只绘制在眼后的独立 `.work-plane`（桌面为 `WorkPlane`），组内按 `index` 排序以防止焦点改变引起站点互换。
   - 眼面渲染只接收 `frame.optics` 中的入射光方向、颜色与强度，不得采样舞台几何或内容。
4. **WorkPlane 网格兼容约束**：
   - `amethyst-space.js` 的全部图元只能输出凸多边形填充（扇形三角化安全）、纯色 RGBA 数组或线性渐变 `{start, end, colors}`、凸裁剪区；不依赖径向渐变、blur、shadow、arc 或文字。
   - 每个状态在冻结帧（`beat = 0`）必须输出完整可辨认的构图（至少 20 条路径，不超过 600 条）。
5. **情绪环境层与极简留白**：
   - `waiting`（`ember`）、`complete`（`bloom`）与 7 种非待命情绪 `moods` 均使用 `room: 0`（双眼保持全尺寸），`moods` 的最大透明度限制在 `0.55` 且避开核心装饰。`idle` 保持绝对纯净。
6. **阶段 1 / 阶段 2 门控**：
   - 阶段 1 只在浏览器端完成设计、两轮遮标反模板自检、动态视频与 JS 回归测试，暂不修改 `desktop/*.cpp`、`RiveEyeScene.qml`、`tests/qml/*` 或 `.riv`。

## 阶段 2 同步方案

由于桌面 Plasma 已通过 CMake 拼接脚本复用 `amethyst-stage.js` → `amethyst-space.js` → `amethyst-panels.js` 并交由 `WorkPlane` 绘制，`.riv` 素材无需改动。阶段 2 只需：
1. 构建并验证 QML 拼接包；将 `RiveEyeScene.qml` 对 `panels` 的命名按需泛化。
2. 重写 `tests/qml/tst_rive.qml` 的 `test_activity_cues`（去掉对旧 `cards` 和 `project` 的依赖，按各物种实际足迹采样像素）。
3. 使用 `DebugPerformance` 测量 `WorkPlane` 的 CPU 与顶点数，必要时在 `desktop/work-plane.cpp` 增加原生羽化光晕图元替代多层叠加盘。
4. 通过 `npm run desktop:test`、`npm run desktop:wallpaper:rig` 与实际 Plasma 日志验收。
