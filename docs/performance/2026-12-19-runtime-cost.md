# Eyes 运行时开销实测（2026-12-19）

本轮保留三项改动。纯向量画板省下一个多采样深度模板附件，终端面板共用投影计算，静止的 Rive 输入复用上帧向量纹理。正常待命继续播放微动。没有根据遮挡停钟，没有量化姿态、降低 DPR、改变 4× MSAA 上限或低采样 SMAA 兜底。

## 组合结果

`running` 总 CPU 每帧减少 1.279 ms（19.3%），其中主线程减少 1.155 ms。减少动态效果的待命（reduced）总 CPU 降 27.3%，渲染线程降 77.5%，GPU 均值降 50.7%，自愿切换降 26.8%。这些指标各自五对都改善。四种场景 20 对的总驻留均下降，主要来自 GTT。正常 idle 的自愿切换没有减少，GPU 均值只低 1.7%。首组各动态场景的 GPU P95 均值都有上升，不能推断普遍的 GPU 加速。空窗口仍明显更轻。

**editing 只确认内存收益。** 首组 CPU 和 GPU 均值分别升 3.2%、9.3%，GPU 中位数反而下降。单独把顺序改为 Final→A，每次延长到 5 s，再做五对。仍按改前→改后列出，CPU 均值（中位数）5.154 (5.188) → 5.046 (5.020)，GPU 1.477 (1.618) → 1.434 (1.409)，P95 3.671 (4.647) → 3.203 (2.462)，gfx 均值 1.625 → 1.648。两次的总驻留均稳定下降 63.25 MiB。时间方向不一致，无法把波动归因于单个因素。

耗时为 ms/帧，显存为 MiB。每个数字先按单次运行计算，再对五次取均值或中位数。P95 没有跨轮混合帧样本。

### 五轮均值

| 场景 | 版本 | FPS | CPU 总 / 主 / 渲染 | GPU 均值 / P95 | gfx | V 分配 / V 驻留 / 总驻留 | 自愿切换/s |
|---|---|---:|---:|---:|---:|---:|---:|
| editing | A | 59.94 | 5.547 / 2.997 / 1.792 | 1.462 / 2.346 | 1.647 | 257.10 / 9.67 / 269.12 | 1038 |
| editing | Final | 60.03 | 5.725 / 3.101 / 1.853 | 1.598 / 2.765 | 1.920 | 193.85 / 7.26 / 205.87 | 1025 |
| running | A | 59.96 | 6.638 / 4.387 / 1.556 | 1.192 / 2.116 | 1.268 | 257.10 / 9.67 / 269.12 | 983 |
| running | Final | 60.00 | 5.359 / 3.232 / 1.480 | 1.088 / 2.244 | 1.170 | 193.85 / 12.07 / 205.87 | 991 |
| idle | A | 60.01 | 4.796 / 2.376 / 1.718 | 1.571 / 2.525 | 1.720 | 253.10 / 12.07 / 265.12 | 1065 |
| idle | Final | 59.98 | 4.521 / 2.209 / 1.661 | 1.545 / 2.603 | 1.712 | 189.85 / 12.06 / 201.86 | 1070 |
| reduced | A | 60.00 | 4.009 / 2.054 / 1.344 | 1.335 / 2.099 | 1.419 | 257.10 / 12.07 / 271.12 | 965 |
| reduced | Final | 59.97 | 2.913 / 2.141 / 0.303 | 0.658 / 0.852 | 1.236 | 193.85 / 12.06 / 205.86 | 706 |

### 五轮中位数

| 场景 | 版本 | FPS | CPU 总 / 主 / 渲染 | GPU 均值 / P95 | gfx | V 分配 / V 驻留 / 总驻留 | 自愿切换/s |
|---|---|---:|---:|---:|---:|---:|---:|
| editing | A | 59.92 | 5.447 / 2.947 / 1.764 | 1.475 / 2.445 | 1.656 | 257.11 / 12.07 / 269.12 | 1035 |
| editing | Final | 60.01 | 5.577 / 3.030 / 1.841 | 1.292 / 2.618 | 1.768 | 193.85 / 12.06 / 205.87 | 1028 |
| running | A | 59.96 | 6.583 / 4.335 / 1.557 | 1.071 / 1.975 | 1.130 | 257.11 / 12.07 / 269.12 | 977 |
| running | Final | 59.96 | 5.230 / 3.150 / 1.483 | 1.072 / 1.967 | 1.123 | 193.85 / 12.07 / 205.87 | 995 |
| idle | A | 59.98 | 4.859 / 2.353 / 1.741 | 1.406 / 2.396 | 1.534 | 253.10 / 12.07 / 265.12 | 1062 |
| idle | Final | 59.98 | 4.326 / 2.141 / 1.605 | 1.420 / 2.422 | 1.477 | 189.85 / 12.06 / 201.86 | 1071 |
| reduced | A | 59.98 | 3.861 / 1.950 / 1.330 | 1.183 / 2.255 | 1.235 | 257.10 / 12.07 / 271.12 | 965 |
| reduced | Final | 59.96 | 2.878 / 2.126 / 0.299 | 0.731 / 0.941 | 1.286 | 193.85 / 12.06 / 205.86 | 710 |

### 测量边界

- 基线 A 为 `af95b28`，Final 为本轮工作树。两者都用新版 [C++ 计量器](../../tools/render-benchmark.cpp)和[同一个 QML 场景](../../tools/render-benchmark.qml)，分别冻结共享脚本、QML、素材、着色器和原生插件。使用缓存渐变模拟磨砂背景，实际运行双采样玻璃、WorkPlane 与 Rive。未计入首次壁纸模糊、Plasma 容器、其他程序或外部 KWin 合成的成本。与[上一轮](2026-11-02-render-cost.md)的 3.20 ms CPU、1.48 ms GPU、326 MiB 不同场景，不能跨轮相减。
- Arch Linux 7.3.6，Radeon 680M（Rembrandt），Mesa 26.3.1，Qt 6.12.1 threaded OpenGL RHI，RelWithDebInfo。KWin 6.8.3 虚拟 Wayland 输出 2240×1400，60 Hz，实测窗口 1600×1000，DPR 1.4。物理内屏每次启动测量前均读到 DPMS On，计时器和 DRM 均有真实硬件提交。测试窗口只出现在隔离会话。未安装、替换用户壁纸或改动系统配置。
- 每次启动新进程，跳过前 2 s。初查测 4.5 s，独立假设每组交替 A→B 六对，最终每状态五对，每次测 3 s，约 180 帧间隔。使用固定随机源、实时模型时钟。没有固定 GPU 频率，没有剔除慢轮。每组以同期对照为准。样本少且先后顺序固定，小幅差异可能来自调频、其他桌面负载及动画相位。
- 总 CPU 用进程时钟，主线程和渲染线程用各自 CPU 时钟，差额含驱动工作线程。按首末回调之间的帧间隔数归一化。GPU 用 QRhi 的 `lastCompletedGpuTime`，仅取有效样本，P95 按每轮排序后取第 ⌊0.95N⌋ 项（从 0 起）。DRM gfx/compute 是进程引擎计数差，含计时区间外的图形工作如交换链操作，和 GPU 时间不能相加。
- 从 `/proc/self/fdinfo` 按设备和 client ID 去重。**V 分配**为 `drm-total-vram`，**V 驻留**为 `drm-resident-vram`，**总驻留**为 V 驻留加 `drm-resident-gtt`，均为结束时快照。集成显卡在两种域间迁移内存，应同时看三列。不能把分配量或总驻留当作独占物理显存。
- 内核未开启调度统计，未修改 sysctl。以 `getrusage(RUSAGE_SELF).ru_nvcsw` 的每秒增量近似进程阻塞再调度频度。它会包含线程同步，不等同于 `sched_wakeup` 事件或硬件从低功耗状态唤醒的次数。

## 基线热点

独立初查，每项一次。时间均为 ms/帧，最后两列为 MiB、次/s。

| 场景 | CPU 总 / 主 / 渲染 | GPU 均值 / P95 | gfx | 总驻留 | 自愿切换 |
|---|---:|---:|---:|---:|---:|
| running | 6.910 / 4.505 / 1.675 | 1.360 / 2.355 | 1.630 | 269.12 | 966 |
| editing | 5.229 / 2.751 / 1.768 | 1.547 / 2.420 | 1.745 | 273.52 | 1048 |
| idle | 5.051 / 2.506 / 1.786 | 1.735 / 3.155 | 2.141 | 265.11 | 1142 |
| reduced | 4.316 / 2.156 / 1.507 | 1.316 / 2.309 | 1.539 | 265.11 | 958 |
| 60 Hz 空窗口 | 0.900 / 0.278 / 0.243 | 0.008 / 0.009 | 0.784 | 67.34 | 719 |

在基线副本用线程时钟分段，预热 80 帧，主线程约 201 次、渲染线程 200 次。下表按 running 排序，括号内为该项占表中 running 已计时段的比例。插桩包含跨语言调用开销，未覆盖驱动及 Qt 全部工作，不能把分段相加替代进程计时。

| 路径 | running | editing | idle |
|---|---:|---:|---:|
| 主线程，面板投影与 WorkPlane 路径 | 1.358 (29%) | 0.308 | 0.003 |
| 主线程，StageDirection.sample | 1.193 (26%) | 1.043 | 0.853 |
| 渲染线程，画板 draw / 路径几何 | 0.734 (16%) | 0.839 | 0.783 |
| 主线程，simulation.update | 0.612 (13%) | 0.686 | 0.558 |
| 主线程，其余 frame 绑定及更新 | 0.263 (6%) | 0.298 | 0.266 |
| 渲染线程，状态机和画板推进 | 0.247 (5%) | 0.354 | 0.318 |
| 主线程，QVariantMap 批量输入 | 0.147 (3%) | 0.169 | 0.152 |
| 渲染线程，记录绘制命令 | 0.050 (1%) | 0.067 | 0.060 |

- 本机缺少 perf，使用 gperftools 999 Hz 采样 editing，含启动共 2235 样本。包含子调用的占比依次为 drawPath 13.6%、toVertices 6.5%、clipTriangles 6.3%、StateMachineInstance::advance 2.5%、updateInputs 2.1%、LinearAnimationInstance::advance 0.1%。嵌套调用不能累加。QV4 的标记和回收也有开销，部分系统库缺调试符号，具体 JS 热点采用分段计时复核。现有零权重 apply 跳过、无事件素材跳过回调扫描与裁切缓存仍有效，未改动画推进、4096 路径精度或缓冲上传策略。
- 每帧平均 16 条 Rive 路径，14 条裁切、14 条渐变，零透明度路径 0 条。提交给 updateGeometry 的顶点 running 8005、editing 9429、idle 11081。实际离屏目标 1986×1543，4×。按每样本 4 字节估算，深度模板和颜色各 46.76 MiB，单采样 resolve 11.69 MiB。驱动布局、元数据及其他缓冲未计入估算。移除深度模板实测省约 63.25 MiB，占基线总驻留 23.5%。动态紧框还需维护眼形、辅助元素、透视和亚像素采样相位，存在重分配及截边风险，本轮未实现或声称其收益。
- 检查 GLSL 和 SPIR-V。amethyst.frag 透明区仍读一次 source 后提前返回，玻璃区域另读两次 pane，含 length 和 pow，无动态循环。参考 eye.frag 不采样纹理。没有逐片元硬件计数，不能从静态指令数推断带宽占比。

## 独立实验

数字为六轮均值（中位数），箭头两端只改变该项。胜次按每对中指标更低的一方计。[逐轮记录](2026-12-19-runtime-cost.json)保留控制组和候选组。

| 变更和场景 | 指标 | 对照 → 候选 | 胜次 | 处理 |
|---|---|---|---:|---|
| A→S 纯向量免模板，editing | 总驻留 MiB | 269.120 (269.121) → 205.867 (205.867) | 6/6 | 保留 |
| S→D 复用向量纹理，reduced | CPU | 4.355 (4.366) → 3.075 (3.099) | 6/6 | 保留 |
| S→D 同组 | GPU | 1.563 (1.483) → 0.591 (0.572) | 6/6 | 保留 |
| D→P 终端投影，running | CPU | 6.929 (6.898) → 5.817 (5.940) | 6/6 | 保留 |
| S→M 跳过黑底下的渐变，editing | 渲染线程 | 1.922 (1.914) → 1.452 (1.406) | 6/6 | 丢弃，有像素变化 |
| S→J 减少 controls 和姿态副本，editing | CPU | 5.589 (5.639) → 5.434 (5.424) | 3/6 | 丢弃，均值仅降 2.8% |
| P→FP 在提前返回前求导，idle | GPU | 1.482 (1.486) → 1.698 (1.679) | 1/6 | 仅作诊断，均值增 14.6% |
| P→K 缓存脚本键数组，editing | CPU | 4.986 (5.066) → 5.171 (5.042) | 1/6 | 丢弃，均值增 3.7% |

1. **深度模板**。ADR-015 已在 CPU 上对向量网格预裁切。创建目标时检查图像和嵌套画板，有任一种就保留原模板路径。纯向量省去附件、裁切管线和模板引用，颜色混合、采样数及目标坐标不变。V 分配 257.104→193.851，V 驻留 12.069→12.066，GTT 驻留 257.051→193.801 MiB。CPU 5.574→5.477，GPU 1.471→1.593，GPU 各胜三次，仅认定内存收益。
2. **相同输入**。复用已有批量属性比较的结果。仅当 Rive 输入变化或重新可见才显式请求向量更新。保留加载、尺寸变化、模型、WorkPlane 和玻璃合成更新。适用于当前由静态基姿构成、时钟由共享模型驱动的素材。没有额外 epsilon。减少动态效果下，渲染线程 1.462→0.319，GPU P95 2.616→0.899，gfx 1.784→1.005，自愿切换 952→715 次/s。主线程 2.216→2.274，仍有模型和绑定成本。
3. **终端投影**。每个面板计算一次 yaw/pitch 的正弦余弦，矩形直接传标量，填充和描边共用已投影顶点，逐点透视除法保留。主线程 4.582→3.472，降低 24.2%。Node VM 在两种尺寸、光标开关、running 与 editing 切换的 480 帧中比较 78395 次 addPath/setClip 的序列化参数，完全相同。

## 宿主、光标与 IPC

原桌面宿主保留运行。临时副本只将 WebSocket 端口改为 48379，独立 D-Bus、运行目录和一个本地 WebSocket 客户端，关闭壁纸挂载。每次命令后发送一个鼠标坐标，等 0.5 s，按线程求和读取 `/proc/PID/task/TID/schedstat` 的运行纳秒和 `status` 的自愿切换数，间隔 4 s。宿主代码未变，以下数据适用于两组，未把它加进渲染器。

| 场景 | 宿主 CPU ms/s | 按 60 Hz 折算 ms/帧 | 自愿切换/s |
|---|---:|---:|---:|
| hide、show 待命、editing、running 各自静止 | 0 | 0 | 0 |
| running 中 120 Hz 移动光标 | 49.58 | 0.827 | 372.92 |

移动期间 4.001 s 内同步调用 480 次 D-Bus，宿主消耗 198.37 ms。整段脚本包括快照及命令共收到 125 条 WebSocket 消息、7988 字节有效载荷。Wayland 使用 32 ms 单次定时器合并推送，140 ms 轮询属于 X11 回退。静止窗口内未测到常驻轮询。移动成本集中在事件到达后，接收端继续节流无法消除上游 D-Bus 投递，故未改光标语义。短窗口不涵盖托盘交互、重新连接、挂载及会话异常。

## 画质与回归

[固定步进采集场景](../../tools/tst_render_capture.qml)在真实硬件上用 Qt Quick grabImage 读回 1400×980 像素。每个状态重建固定随机源，1/60 s 步进 15 帧、再 63 帧、加入指针后 15 帧、眨眼后 4 帧，各等 55 ms 读回。28 个状态共 112 张，153664000 个像素，任一 RGBA 通道不同即计数，没有容差或遮罩。

| 比较 | 不同像素 | 比例 | 最大单通道差（8 bit） |
|---|---:|---:|---:|
| 原着色器 A 重跑 A | 3117 | 0.002028% | 95 |
| 原着色器 A 对 P（与 Final 的 ui 目录相同） | 3256 | 0.002119% | 107 |
| 诊断着色器 A 对 S | 0 | 0 | 0 |
| 诊断着色器 A 对 P | 0 | 0 | 0 |
| 诊断着色器 S 对 M | 622 | 0.000405% | 17 |
| 原着色器 A 对 P，减少动态效果，76832000 像素 | 1632 | 0.002124% | 91 |
| 诊断着色器 A 对 P，减少动态效果，76832000 像素 | 0 | 0 | 0 |

**产品着色器的读回没有做到逐字节一致。** 基线重复渲染也有相近数量的离散差异。另取 16 张排查，重复 A 的 1858 次 ≥48 字节的 QRhi 上传哈希一致，OpenGL 有 424 个不同像素，Vulkan 有 327 个。直接输出 Rive 纹理时归零。将 `fwidth(uv)` 移到按像素分支返回之前，重复差异也归零，说明主要干扰来自玻璃边缘非一致控制流内的屏幕导数。两侧都套用该诊断改动后再比较，可以检出 M 对边缘覆盖的影响。M 虽省 CPU，仍予否决。诊断版增加 GPU 耗时，未交付。有限采样无法保证所有时刻和所有驱动逐像素一致。

- `npm run check && npm test` 通过，168 项。另运行 `npm run desktop:build` 与 `cmake --build build --target eyes-geometry-test && build/eyes-geometry-test` 通过。
- 隔离 KWin 1× 的 `npm run desktop:test` 通过 318 项，XWayland 2× 的 `npm run desktop:hidpi:test` 通过 219 项。新增检查覆盖静止五次模型更新无向量更新、切换情绪后恢复更新。
- 首轮 editing 笔尖测试命中 12 点，要求大于 12。原版和改版在 1×、2× 都能复现，同位置的细线落在稀疏探针之间。保留原探针，在两个方向插入中点，要求同比增加至大于 48 点，闭眼前后稳定比例仍须大于 95%。以上通过数为修正网格后的完整重跑。

## 复测

在仓库根目录用 Bash 执行。先构建现版，再从 Git 归档基线，复用本地已校验依赖，避免切换当前工作树。两套冻结目录使用同一计量器。单独复测 S 时在 A 的临时源码上只换 `RiveQuality.cmake` 和 `RiveBatching.cmake`。D 再换 `RiveScheduling.cmake` 和 `RiveEyeScene.qml`，P 再换 `amethyst-panels.js`。每次重建后独立复制整个 wallpaper-ui 目录。

```bash
set -euo pipefail
npm run desktop:build
cmake --build build --target eyes-render-benchmark
export T=$(mktemp -d)
mkdir -p "$T/src" "$T/A/shots" "$T/Final/shots"
git archive af95b28 | tar -x -C "$T/src"
cmake -G Ninja -S "$T/src" -B "$T/old" -DCMAKE_BUILD_TYPE=RelWithDebInfo \
  -DFETCHCONTENT_SOURCE_DIR_EYES_RIVE_QT="$PWD/build/_deps/eyes_rive_qt-src" \
  -DFETCHCONTENT_SOURCE_DIR_EYES_RIVE_RUNTIME="$PWD/build/_deps/eyes_rive_runtime-src"
cmake --build "$T/old" -j2 --target EyesRive eyes-eye-shader
cp -r "$T/old/wallpaper-ui" "$T/A/ui"
cp -r build/wallpaper-ui "$T/Final/ui"
for v in A Final; do
  sed 's@\.\./build/wallpaper-ui@ui@g' tools/render-benchmark.qml > "$T/$v/test.qml"
  cp tools/tst_render_capture.qml "$T/$v/"
done
cat > "$T/run" <<'EOF'
#!/bin/bash
set -euo pipefail
timeout 8 kscreen-doctor output.Virtual-0.scale.1.4
sleep .5
timeout 8 kscreen-doctor -o
for mode in editing running idle reduced; do
  for round in {1..5}; do
    for v in A Final; do
      grep -H . /sys/class/drm/card*-eDP-*/dpms
      EYES_BENCH_MS=3000 timeout -k 2 22 build/eyes-render-benchmark \
        "$T/$v/test.qml" "$mode" >> "$T/$v-$mode.jsonl"
    done
  done
done
for v in A Final; do
  timeout -k 3 90 /usr/lib/qt6/bin/qmltestrunner -input "$T/$v/tst_render_capture.qml"
done
touch "$T/finished"
EOF
chmod +x "$T/run"
(
  export XDG_CONFIG_HOME="$T/config" XDG_CACHE_HOME="$T/cache" XDG_RUNTIME_DIR="$T/run-dir"
  export XDG_DATA_HOME="$T/data" XDG_STATE_HOME="$T/state"
  mkdir -m700 "$XDG_CONFIG_HOME" "$XDG_CACHE_HOME" "$XDG_RUNTIME_DIR" "$XDG_DATA_HOME" "$XDG_STATE_HOME"
  unset DISPLAY
  export WAYLAND_DISPLAY=eyes-bench QT_QPA_PLATFORM=wayland QSG_RHI_BACKEND=opengl
  timeout -k 8 600 dbus-run-session -- kwin_wayland --virtual --no-lockscreen --xwayland \
    --socket eyes-bench --width 2240 --height 1400 --exit-with-session "$T/run"
)
test -f "$T/finished"
python3 - "$T" <<'PY'
import json, statistics, sys
from pathlib import Path
from PIL import Image, ImageChops
root = Path(sys.argv[1])
for path in sorted(root.glob("*.jsonl")):
    rows = [json.loads(line) for line in path.read_text().splitlines()]
    assert len(rows) == 5 and all(r["dpr"] == 1.4 and r["gpu_samples"] for r in rows)
    for key in rows[0]:
        if isinstance(rows[0][key], (int, float)):
            values = [r[key] for r in rows]
            print(path.stem, key, statistics.mean(values), statistics.median(values))
files = list((root / "A/shots").glob("*.png"))
assert len(files) == 112
total = changed = maximum = 0
for path in files:
    a, b = [Image.open(root / v / "shots" / path.name).convert("RGBA") for v in ("A", "Final")]
    assert a.size == b.size
    r,g,b,alpha = ImageChops.difference(a,b).split()
    high = ImageChops.lighter
    hist = high(high(r,g), high(b,alpha)).histogram()
    total += sum(hist)
    changed += sum(hist[1:])
    maximum = max(maximum, max(i for i,n in enumerate(hist) if n))
print(changed, total, 100 * changed / total, maximum)
PY
```

- 单项改用六轮及上文相应场景。反序复核改为 Final 在前，A 在后，`EYES_BENCH_MS=5000`。空窗口用 `empty`。采样时在隔离会话内运行 `CPUPROFILE_FREQUENCY=999 CPUPROFILE="$T/prof" LD_PRELOAD=libprofiler.so EYES_BENCH_MS=7500 build/eyes-render-benchmark "$T/A/test.qml" editing`，随后 `jeprof --text --cum build/eyes-render-benchmark "$T/prof"`。调度测试与性能计量分开运行。
- 诊断时只在临时副本中将 `vec2 gap=...` 整行移至 `vec2 uv=...` 后，再把 `if(pixel.a...)` 提前返回块移到 gap 和 shift 之间。用 `/usr/lib/qt6/bin/qsb --glsl '100 es,120,150' --hlsl 50 --msl 12 -o "$T/$v/ui/amethyst.frag.qsb" "$T/test.frag"` 为两侧编译相同的副本。静止检查在两处模拟器构造参数加入 `reducedMotion: true`，逐状态采集 180 步与再走 1 步两张，将文件数断言改为 56。
- 宿主复测在隔离源码副本修改 `kBridgePort` 到空闲测试端口，重建 `eyes-desktop`，仅在上述独立会话内以 `EYES_DISABLE_WALLPAPER_GUARD=1 "$T/old/eyes-desktop" --hidden` 启动。连接本地 WebSocket，用临时运行目录的 eyes.sock 发送换行结尾命令。移动探针按绝对时间每 1/120 s 调用一次会话总线 org.eyes.Desktop 的 /Cursor、org.eyes.Desktop.SetPosition，坐标 (120+i, 150)，共 480 次，每次超时 1 s。最后发 quit 并回收测试进程。
