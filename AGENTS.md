# AGENTS.md — Eyes 仓库记忆

## 项目目标

- 唯一产品名称为 **Eyes**。命令、界面、文档与公共接口统一使用该名称；旧名称只允许出现在升级清理逻辑及其回归用例中，不保留运行别名。

Eyes 是 Agent harness 的桌面存在层。Agent 工作时，它会在壁纸上方显示一层半透明磨砂玻璃和一双紫色抽象眼睛，用连续动画表达好奇、思考、专注、等待、完成等状态。

浏览器调试台与 KDE 桌面版必须继续共用同一套眼睛引擎。浏览器调试台保留在 `http://127.0.0.1:5173/`，桌面版用于真实工作周期。

## 不可破坏的产品约束

- 桌面层只能覆盖壁纸。桌面图标、任务栏、普通应用窗口和系统面板必须位于 Eyes 上方。
- 桌面必须使用 Plasma 原生壁纸插件；后台不能创建全屏窗口，插件不能接管鼠标或键盘输入。
- Eyes 只在主屏显示：挂载只选 Plasma 屏幕 0（始终对应优先级最高的输出）上的桌面，
  每个活动各一个；其他显示器保留原壁纸。恢复仍覆盖所有有保存记录的桌面。见 ADR-013 修订。
- 桌面壁纸只渲染磨砂背景、双眼及共享表情附属元素，不渲染标题、状态说明、产品名或 HUD 角标；文字只保留在浏览器调试台与控制面板。
- 双眼是全屏视觉中心；尺寸随屏幕缩放，不设置会限制大屏表现的固定像素上限。沉浸构图纵向拉长 1.28 倍，中心位于高度约 43%，纵向注视整体位移乘以 0.7；浏览器和桌面必须共用 getLayout。
- 眼形采用无圆角的矩形/弯带；主体与边缘均保持清晰，只保留像素级抗锯齿；禁止眼形模糊、边缘羽化、外围光晕或圆角。
- 动画必须以连续弹簧参数过渡。不要用离散帧替换眼形，避免表情切换时跳变。
- 高光是低对比、柔边的紫色面光，用于补充神态和注意力。它不能变成抢眼的小亮点，也不能与眼形反向旋转。
- 主面光在待命时位置稳定，只允许极弱的亮度呼吸；另有两块低亮度的小矩形反光沿固定方向缓慢流动、淡入淡出，不旋转、不随机抖动，不抢夺眼形的视觉重心。关闭自然动作或减少动态效果时暂停小反光流动。
- 开心状态是上下两条边同步弯曲、厚度一致的长方形眼睛。
- 安装后的桌面版追踪 KDE 全局系统光标；WebUI 只追踪页面内光标。两者必须保留各自作用范围。
- 光标注意力应同时影响视线、高光、近侧眼形、眼距和轻微倾斜，但幅度受控，不覆盖当前情绪。
- 光标只在移动时占有视线：静止约 4 秒后视线交还给当前心情/工作状态自己的表演，再次移动时以一次扫视和短暂睁大看回去；最后坐标始终保留，关闭自然动作或减少动态效果时不放开。不要恢复“静止光标永久锁住视线”，否则桌面上所有台本扫视都不会出现。见 ADR-020。
- `complete` 先显示开心状态约 4.5 秒，再自动淡出。只读命令不能取消这个计时器。
- 从隐藏到显示必须播放苏醒序列：闭眼低垂 → 眼睑轻颤 → 压回起势 → 约 0.28 秒一口气睁开 → 视线迟一拍抬向观众并略微越过 → 睁大凝视停留 → 一次定神眨眼（约 1.9 秒，0.8 秒内睁开，见 ADR-019；触发与门控见 ADR-018）。它是“惊鸿一瞥”，不得退回缓慢抬眼缝的拖沓节奏。快只能来自时长短：曲线必须保持速度与加速度连续，禁止冲量、ease-out 起步或停顿后速度突变，睁眼峰值速度须低于普通眨眼的回睁。睁大凝视通过混入待命吸气姿态（Rive `idleact` 权重，并同步混入样条眼睑目标）实现，只改姿态弹簧在 Rive 上不可见；开心与困倦不做睁大。序列等场景加载和磨砂层稳定后才开始。它只在共享引擎里由 `wake()` 驱动，复用 `blink` 输入，不改 Rive 素材；桌面在壁纸 `shown` 变真时调用，已显示时换状态不重播，减少动态效果不播放。
- 用户隐藏必须持久压过智能体活动：`eyes hide`、托盘“隐藏 Eyes”和从显示态触发的托盘切换写入
  `$XDG_STATE_HOME/eyes/user-visibility`，后台可继续接收状态但不得渲染或发布注意力；
  Codex hook 和命令客户端不得自动启动缺失宿主。只有 `eyes show`、托盘“显示双眼”等明确
  显示请求可清除该状态。`idle` 仍只是会话结束的临时隐藏。见 ADR-011。
- 托盘“退出”和 `eyes quit` 先写入退出抑制状态再结束宿主；systemd 用户服务只能
  `Restart=on-failure`，不得用 `Restart=always` 把用户主动退出重新拉起。
- 工作舞台：只有 `running` 使用分页终端窗，`reading`/`reviewing` 可用无标签玻璃页；其余状态不得使用矩形窗口框或共享卡片壳子，各有独立空间物种；舞台只画在眼外的独立平面，眼内不得出现任何工作符号；舞台图元必须是 WorkPlane 可绘制的凸填充/线性渐变。见 ADR-022。
- 跟随的 Agent 由用户在托盘右键菜单“跟随 Agent”选择，也可用 `eyes agent` 设置；
  选择保存在 `$XDG_STATE_HOME/eyes/agent-source`（`all` 之外的 `codex`/`claude`/`pi`/`opencode`）。
  各适配器给事件打上 `source` 标记，共享引擎据此丢弃未被跟随的那一路；切换时画面退回待命，
  不得让上一个 Agent 的状态留在墙上。未选择时默认跟随全部，保持既有行为。

## Agent 项目记忆与任务状态

- 新 Codex 会话先运行 `bd prime`，再处理非平凡开发任务。它提供当前任务、
  依赖、持久记忆与会话恢复说明；不要把任务状态改写到 Markdown TODO 或注释中。
- Serena 是代码语义检索、符号编辑和长期架构记忆层。连接后先激活当前目录并读取
  `mem:core`，再按其中引用读取当前任务需要的记忆。
- 非平凡工作先查 `bd ready --json`；需要新增工作时运行 `bd create`，开始执行时
  用 `bd update <id> --claim`。完成且验证通过后再 `bd close <id>`。
- 记忆归属：Beads 保存任务、验收条件、依赖、进度和 `bd remember` 操作知识；
  Serena 保存稳定的代码地图、架构不变量、故障定位路径和跨会话设计知识；
  `AGENTS.md` 只保留强制规则与入口；已接受的架构决策仍以 ADR 为准。
- 只把可复用、非显而易见且预计稳定的信息写入长期记忆。不要保存凭据、token、
  用户数据、机器相关路径、临时日志或一次性任务细节。
- 不要在仓库内再创建 `.codex/hooks.json`。用户级 `~/.codex/hooks.json` 已驱动
  Eyes 生命周期，项目级重复 hooks 会导致状态重复；本项目的 Beads 上下文通过
  `bd prime` 显式加载，Serena 通过项目级 MCP 接入。

## 目录地图

- `eyes-core.js`：共享眼睛几何、表情参数、弹簧、高光、眨眼和 Canvas 渲染核心。
- `amethyst-stage.js`、`amethyst-space.js`、`amethyst-panels.js`：共享紫晶舞台编排、2.5D 空间词汇与 20+7 种物种（仅 `running` 用分页终端窗，`reading`/`reviewing` 用无标签玻璃页），全部输出 WorkPlane 兼容的凸填充与线性渐变，不污染眼面。见 ADR-022。
- `frame.face`：共享整体三维朝向与透视矩阵，覆盖眼睛、高光和全部小元素；正 yaw 向右看时左侧出屏、右侧入屏。朝向弹簧稍迟于视线；相机距离为 850 模型单位，yaw/pitch 限幅为 ±0.38/±0.28 弧度。浏览器 CSS 与桌面 Matrix4x4 共用 getFaceMatrix/getFaceScreenMatrix，不在宿主复制角度参数或重复叠加 tilt。浏览器尺寸使用 clientWidth/clientHeight，指针使用未变换舞台坐标，不用投影后的画布边界反馈布局。辅助元素在整体投影内、眨眼压缩外。见 ADR-010。
- `ACTIVITIES` 是 20 种工作状态目录，`EXPRESSIONS` 合并八种情绪与工作状态；各状态共用眼形、起势、三种动作、视线和道具弹簧。`eyes activity ID` / `setActivity(ID)` 为精确入口。活动元数据随 Rive manifest 生成并嵌入 Qt 宿主，不在 C++ 维护第二份目录。新增状态须同步 QML 的五个小写输入、Rive 素材、台本与全状态 GPU 回归。纸笔、终端等道具由共享 `accentDesigns` 绘制正面、厚度与切面明暗；`propA/B/C` 驱动落笔、输出、连接和翻页，与眼睑同拍。`getPropViewX/Y` 按视线做透视缩放与旋转，Rive 必须用 `propbase` 加四个方向的 Direct blend 每帧重置基准，禁止恢复会残留前帧变换的 1D 透视混合。道具不随眨眼压扁；见 ADR-009。
- `assets/eyes/eyes.riv`、`rive-renderer.js`：浏览器与桌面默认播放的同一份 Rive 素材及 WASM 适配。Rive 使用真实状态机和向量渲染；Canvas 样条绘制保留为浏览器降级路径。
- `tools/build-rive.mjs`：从共享姿态和动作函数生成 RML，并用本地 Rive CLI 编译素材。修改共享核心或生成器后运行 `EYES_RIVE_CLI=/path/to/rive npm run eyes:author`，同步提交 `.riv` 和 manifest；测试核验源码与素材校验值。普通构建不需要 CLI，不登录、不上传。
- 每种情绪的 Rive 输入包含 `still`、`act`、`entry`、`follow`、`resolve`。它们是静态基姿，动作权重、视线和 `flowphase` 均由共享模型时钟控制，禁止恢复独立运行的眼睑循环。三种互补动作各有弹簧，起势单独衰减，重复状态不重播。`flow` 只控制低亮反光的可见程度。见 ADR-006。
- `cmake/Rive.cmake`、`desktop/rive-settings.h`、`cmake/rive-path-tail.cpp`：固定开源源码和校验值，编译独立 LGPL Qt Quick RHI 插件，注册枚举并修正单位坐标三角化精度。输入名全部小写，避免上游通知连接错误。更新须核对 [vendor/rive/README.md](vendor/rive/README.md)。
- `vendor/sentient-eye-engine/rig.js`：MIT 许可的 Sentient Eye Engine 五点样条内核移植；保留固定上游源码和许可证。浏览器先加载它，CMake 将它与核心合并为 QML 包，不要只安装未合并的 `eyes-core.js`。
- `gallery.html`、`gallery.js`：使用真实引擎的八种情绪与二十种工作状态等尺寸对照。
- `eyes.js`：浏览器生命周期和画布适配。
- `tests/packaging.test.mjs`：旧版本入口清理、当前安装、壁纸 origin 快照、面板隔离与可逆恢复回归。
- `tests/desktop/wallpaper.test.mjs`：真实宿主在启动、显示、隐藏和退出时的壁纸挂载生命周期回归。
- `tests/eyes.test.mjs`：动画连续性、表情收敛、布局、高光和注意力行为回归。
- `app.js`、`index.html`、`style.css`：浏览器调试台和控制面板。
- 浏览器与桌面渲染共享 `eyes-core.js`；不要复制第二套表情参数或眨眼几何。
- 表情通过共享眼睑参数及中段控制点驱动五点样条，上下眼睑各用 `compileSmooth` 编译为四段曲率连续的三次系数；端点切线取弯曲与斜率的解析值。原始 `compile` 仅保留上游一致性回归，不能恢复重复端点造成的反向肩部曲率。Rive 使用等价三次顶点和切线，参考 Canvas/GLSL 继续回归。不要恢复独立二次曲线近似，不要用大角度整眼旋转代替情绪。按用户要求默认启用少量眉线、问号、星星等辅助元素；眉毛须略长于眼宽，以直线切面保留厚眉头、轻折峰和渐细眉尾。思考状态不显示眼镜或独立符号，由半眯眼形与侧上方视线表达；Rive 必须把辅助层绘制在眼形上方，Canvas 与 Rive 保持同一层级。它们补充眼形，共用表情弹簧与 Rive 素材，禁止单独随机飘动或闪烁。无字体路径与姿态统一定义在核心的 accentDesigns / getAccentStates；辅助层不随眨眼压扁，减少动态效果保留静态提示，显式 accents:false 可关闭。调试台缩略图使用同一素材。
- `desktop/main.cpp`：无窗口 Qt 后台、Unix socket、WebSocket、D-Bus、托盘和按屏幕映射光标。
- `desktop/eyes-icon.svg`、`desktop/eyes-tray.svg`：应用菜单图标与托盘标记。两者共用同一组眼部几何，只有底板不同：菜单图标带深色方块保证形状，托盘标记透明以适配任意面板底色。图标只用平色几何，不要引入渐变、光晕或滤镜。
- `integrations/codex/hooks.json`、`integrations/codex/eyes-codex-hook.py`：用户级 Codex 生命周期适配器源；安装到 `~/.codex`，只调用现有 Eyes 命令，错误必须静默并以 0 退出。不要在仓库内保留第二份 `.codex` hook 入口，否则已信任的项目级配置会与用户级配置重复驱动状态。`EYES_CODEX_EYES` 一旦显式指定就独占生效：指向不存在的路径表示"没有宿主"，不得回退到已安装的 `eyes`，否则测试会拉起真实的桌面宿主。引擎按 `$XDG_STATE_HOME/eyes/agent-source` 丢弃未被跟随的 Agent 事件；无 `source` 的事件默认来自 Codex。
- `integrations/claude/`、`packaging/install-claude-hooks.py`：用户级 Claude Code 适配器源与安装器。适配器只翻译 Claude 事件，状态机复用 `integrations/codex/eyes-codex-hook.py`（安装时复制为 `~/.claude/hooks/eyes_hook_engine.py`）；修改引擎后须重新安装两侧。必须零输出（SessionStart stdout 会进模型上下文），错误静默退出 0；安装器只合并 `settings.json` 的 `hooks`，保留其他键与权限位。适配器给事件打上 `source: claude` 标记。见 `docs/CLAUDE-CODE.md`。
- `integrations/plugins/`、`packaging/install-agent-plugins.py`：opencode 插件与 Pi 扩展接入源。两者只翻译宿主事件，状态机同样复用 `integrations/codex/eyes-codex-hook.py`（安装时复制为 `eyes_hook_engine.py`）。适配器给事件打上 `source: opencode` / `source: pi` 标记，供引擎按用户选择过滤。`eyes-bridge.mjs` 串行投递事件、启动引擎进程，并让引擎脱离宿主进程组：opencode 结束一次运行会给整个进程组发 SIGTERM，未脱离时正在投递的事件会被吞掉。opencode 会在同一进程内多次求值插件模块，适配器用 `globalThis` 单例守卫只保留一份订阅与一条事件队列。必须零输出，错误静默退出 0。Pi 在会话开始时读取扩展，安装扩展之前就已打开的 Pi 会话不会加载它，必须 `/reload` 或重启 Pi 才会投递事件；安装器在装完后提示这一点。见 `docs/OPENCODE.md`、`docs/PI.md`。
- `.codex/config.toml`：项目级 Codex MCP 配置，仅注册 Serena；不承载 lifecycle hooks。
- `.serena/`：Serena 项目配置与分层项目记忆；`cache/` 和 `project.local.yml` 为本地状态。
- `.beads/`：Beads issue 数据库配置、Git hooks 与受版本控制的元数据；Dolt 数据库和运行时文件不提交。
- `docs/AGENT-MEMORY.md`：Serena、Beads 与 Codex 的记忆边界、启动协议和验证方式。
- `packaging/plasma-wallpaper/org.eyes.wallpaper/`：Plasma 壁纸包；`main.qml` 管理磨砂缓存和状态桥，`EyeScene.qml` 适配共享模型，`eye.frag` 绘制 GPU 眼睛。
- `RiveEyeScene.qml` 为产品默认场景，使用原生 GPU 插件；`EyeScene.qml` / `eye.frag` 为几何参考。两条路径均须运行 GPU 回归。Rive 使用实际输出尺寸的目标，禁止固定低分辨率画面拉伸到桌面；目标像素比取窗口实际 `Window.devicePixelRatio`（Qt 6.11+，缺失时回落 `Screen.devicePixelRatio`），因为 Wayland 分数缩放下后者被取整（缩放 1.4 时为 2），会让多重采样目标多出约一倍面积，见 ADR-016。
- Rive 桌面场景默认 Automatic 抗锯齿：`cmake/RiveAntialiasing.cmake` 在独立离屏目标中启用显卡支持的多重采样，上限由 CMake 选项 `EYES_RIVE_MAX_MSAA` 决定（默认 4，可设 2/4/8；8× 仅用于画质对照，见 ADR-017），`cmake/RiveQuality.cmake` 在至少 4× 时省去额外 SMAA 后处理，低采样后端自动补 SMAA；显式 SMAA 模式仍可用于质量参考。此取舍经用户允许轻微、难以察觉的质量差异后采用。颜色、模板与绘制管线采样数必须一致，最终合成管线匹配 Qt 实际目标。最终线性取样，预乘透明度只合成一次。路径精度为 4096 单位。GPU 回归覆盖全部 28 种姿态和亚像素位移，检查实际中间覆盖、狭窄过渡和正确淡出，不能只检查轮廓位置。
- `cmake/RiveBatching.cmake` 只合并连续、source-over 且完整裁切几何相同的路径；裁切变化或进入/离开裁切层必须重开通道并清模板。保留绘制顺序、原有 stencil/pipeline 与动态高光，不能让高光模板遮住眼面上的放大镜等道具。性能对比必须确认物理屏幕已点亮；熄屏时模型仍可能报 60 FPS，但没有实际 GPU 提交。见 ADR-014。
- `cmake/RiveGeometry.cmake` / `cmake/rive-clip-cache.cpp` / `desktop/eyes-triangle-clip.h` 在已有三角网格上预裁切向量，并按整个裁切栈（路径与矩阵，按值比较）缓存三角化结果，保留原始 paint 坐标插值；不要用低精度曲线布尔运算替代，不要改变共享眼形。向量裁切完成后清空节点 GPU clip，让清屏和绘制合并为一个颜色通道。`cmake/RiveResources.cmake` 仅在实际需要读取目标颜色的混合模式出现时分配 B / intermediate 多重采样面；首次分配后重绑合成和 SMAA 输入。保留原生输出密度与上述 Automatic 策略，不能关闭低采样后端的 SMAA 兜底；新增复杂裁切须检查 CPU 几何开销。几何回归使用 `cmake --build build --target eyes-geometry-test && build/eyes-geometry-test`，完整约定见 ADR-015。
- `cmake/RiveRuntime.cmake` 在构建目录生成补丁后的 `blend_state_instance.hpp` 并置于下载头文件之前：混合动画推进时不再扫描 keyed 回调（零权重动画占渲染线程约三分之一忙时）。仅在素材没有 Rive 事件时成立，`tests/rive.test.mjs` 守护这一点；下载的源码保持原样，见 ADR-016。
- `tests/qml/tst_eyes.qml`：Qt 6 GPU 实际像素、表情、透明边界和眨眼测试。
- `bin/eyes`：本地控制客户端；连接 `$XDG_RUNTIME_DIR/eyes.sock` 并按需启动宿主。够不到 user manager 时的游离宿主最多一个：pid 记在 `$XDG_CACHE_HOME/eyes/host.pid`，宿主仍存活就不再拉起，否则每次调用都会留下一个没人能连上的宿主。
- `packaging/migrate-legacy-install.sh`：停止并移除旧版本的命令、插件与自启动项，不删除壁纸图片或用户数据。
- `packaging/install-user.sh`：用户级安装、应用菜单注册、Codex hooks 与 KWin 脚本注册。默认关闭登录自启动，也不自动启动宿主；`packaging/install-codex-hooks.py` 合并用户 hooks，不得覆盖其他工具条目。替换 `libEyesRive.so` 前必须先把旧文件改名移走再安装（失败时还原），不能在 plasmashell 仍映射它时就地截断覆盖，否则 SIGBUS 会带走整个桌面。
- `packaging/kwin-eyes-cursor/`：将 KWin 全局光标发送到 `org.eyes.Desktop /Cursor`。
- `docs/MOTION.md`：眼神表演、高光和注意力动作台本。
- `docs/CODEX.md`：Codex Desktop hooks 映射、信任步骤和限制。
- `docs/decisions/018-wake-from-closed-lids.md`：显示时从闭眼睁开的苏醒序列的触发边界、苏醒时钟与启动门控；时间轴已由 ADR-019 取代。
- `docs/decisions/019-wake-as-a-glimpse.md`：当前苏醒时间轴（约 1.9 秒）、视线迟滞、睁大凝视的 Rive 混合方式与调参入口。
- `docs/decisions/020-attention-follows-motion.md`：静止光标交还视线、再次移动时睁大注意的约定与调参入口。
- `docs/decisions/011-user-visibility-intent.md`：用户隐藏/退出高于智能体活动的持久状态约定。
- `docs/decisions/012-opt-in-application-startup.md`：默认关闭登录自启动与应用菜单入口约定。
- `docs/decisions/013-reversible-wallpaper-mount.md`：显示时临时挂载、隐藏时恢复原壁纸的状态文件与迁移约定。
- `docs/gallery/`：开发过程中的视觉快照，不是运行时依赖。

## 运行接口

常用命令：

```bash
eyes start       # 好奇，任务开始
eyes thinking    # 思考
eyes working     # 专注执行
eyes waiting     # 等待用户输入
eyes activity editing  # 精确工作状态，纸笔与低头扫视
eyes complete    # 开心，4.5 秒后淡出
eyes idle        # 隐藏并待命
eyes show
eyes hide
eyes status
eyes agent [all|codex|claude|pi|opencode]
eyes quit
```

调试动作：`eyes blink [double]`、`eyes look X Y [SECONDS]`、`eyes emotion ID`。完整神态为 `idle`、`happy`、`curious`、`thinking`、`focused`、`surprised`、`sleepy`、`confused`。

## 桌面实现要点

- 桌面使用 `org.eyes.wallpaper` Plasma 壁纸插件，后台不能再创建 Layer Shell 背景窗口，否则会遮挡桌面图标。
- Rive 原生 Qt Quick RHI 插件绘制清晰眼形与内部高光；`FrameAnimation` 驱动共享弹簧输入。禁止恢复整屏逐帧 Canvas、WebView 或 CPU 模糊阴影。插件必须 `interactive: false` 且 `enabled: false`，输入继续穿透。
- 产品辅助元素在同一 Rive 素材内以向量绘制；仅参考 GLSL 场景保留 560×340 模型单位的装饰 Canvas。全屏尺寸由共享场景缩放决定，不降低眼睛或辅助元素的 GPU 输出分辨率。
- 静态磨砂由 `ShaderEffectSource live: false` 缓存；仅图片加载、尺寸变化时刷新。隐藏后保留原始清晰壁纸，不依赖 KWin blur。
- Qt 6 ShaderTools 在构建时生成 `build/wallpaper-ui/eye.frag.qsb`，必须随壁纸包安装。不要提交生成文件。
- Plasma 的 QQmlEngine 会缓存旧组件，切换壁纸类型不保证加载新代码。安装器比较场景、共享模型、`.riv` 和 native plugin，变化时刷新 `plasma-plasmashell.service`；验证须在实际 Plasma 日志看到 `Eyes GPU wallpaper loaded` 和 `Eyes Rive wallpaper loaded`。
- 壁纸只在 Eyes 显示期间临时挂载：启动先恢复崩溃或旧版本残留，`shownChanged=true` 才保存原插件与完整壁纸配置并切到 Eyes，隐藏或 `complete` 淡出后恢复，退出前阻塞式恢复。状态文件默认 `$XDG_STATE_HOME/eyes/wallpaper-origin.json`（`0600`），只记录 formfactor=0 的桌面 containment，不记录或修改面板。安装器不得主动挂载 Eyes；用户显示期间主动换壁纸时新选择优先。壁纸包 URL 必须原样保留，不能在配置文件里冻结为亮色图片。磨砂层下的背景必须与 Plasma 自带壁纸解析出同一张图：`main.qml` 用 `Wallpaper.MediaProxy`（`modelImage`）按当前配色方案选 `images` / `images_dark` 和分辨率，只有 `BackgroundType.DayNight` 的动态壁纸才走 `DayNightWallpaper` + `TransientImage`。普通壁纸的背景必须用 `asynchronous: false` 的 `Image` 同步加载：Plasma 先销毁旧壁纸再画新壁纸，其下是黑底，图片晚几帧到达就是一次闪烁；不要换回异步加载，也不要再用 `DayNightWallpaper` 解析普通壁纸（它与 Plasma 的选择会不一致）。参见 ADR-013 修订。
- 挂载和恢复必须同时更新配置文件与运行中的 containment。`kwriteconfig6 --notify` 只保存键值，不能可靠切换已运行的插件，因此成功后还要通过 PlasmaShell `evaluateScript` 按运行中的 `desktop.id` 应用；状态只能在文件和运行时都成功后清除。状态桥客户端须在 URL 就绪后激活，并在 `Open` 后主动请求快照。
- plasmashell 持有自己的配置副本，`kwriteconfig6` 写入的 Eyes `Image/Color/FillMode` 不会被它新建的壁纸读到（会只剩浅色兜底底色）。挂载脚本必须在同一段 `evaluateScript` 里先切换到 Eyes，再用 `writeConfig` 写入这些值；`writeConfig` 会把值推给当时正在显示的壁纸、不看所选配置组，所以绝不能在切换前或切换未生效时写。mock 测试复现不了这一点，修改挂载流程后须在隔离的嵌套 Plasma 会话中验证，用 `npm run desktop:wallpaper:rig`（见 `tools/wallpaper-rig.sh`）。
- 可临时设置壁纸配置 `DebugPerformance=true`，日志每 5 秒报告 `EYES_PERF GPU`。不要只凭独立测试窗口的帧率宣布桌面已修复。完成测量后关闭日志。
- 常驻默认 `AnimationFps=60`（20–60）。`AnimationClock.qml` 仍用 FrameAnimation 累计真实帧间隔，隐藏后停钟且不追补隐藏时间。`cmake/RiveScheduling.cmake` 让 Rive 仅随模型更新，在当前帧 prepare 阶段绘制并缓存向量和 SMAA；不要恢复原生自刷新或每帧反向输入轮询。淡出后 Loader 卸载眼睛场景以释放渲染目标；宿主继续待命。见 ADR-008。Rive 离屏纹理只在 `eyesRedraw` 的那一趟按实际 `projectionMatrix()` 的 Y 方向确定翻转（`riveProjectionFlipsY`），并把结果缓存给同帧其他目标复用；`texturetargetnode` 的混合通道使用自己的投影。不能改回 `rhi->isYUpInFramebuffer()`，也不能在每个目标上重算最终合成翻转：Qt Quick 会对同一节点用不同投影多次 prepare/render，曾导致 Plasma 桌面倒置。见 ADR-021。
- WebSocket 桥仅监听 `127.0.0.1:38271`。断开后必须隐藏画面，避免后台停止后仍残留最后一帧眼睛。
- KWin 脚本通过 `workspace.cursorPosChanged` 推送全局指针位置。静止时不再发事件，最后一个有效坐标必须持续保留；禁止按事件超时回退到 Wayland 的 `QCursor::pos()`（无焦点时可能返回原点）。仅 X11/xcb 在未取得 KWin 坐标前可用全局 QCursor 回退，未知坐标时 attention.active=false。
- 桌面壁纸只做纯模糊（blur=1、blurMax=64、blurMultiplier=1），不叠加白色蒙版、渐变、边框，不调整饱和度、亮度或对比度。
- 登录自启动默认关闭。安装脚本不得创建
  `~/.config/autostart/eyes-desktop-autostart.desktop`、不得启用
  `eyes-desktop.service`，也不得在安装结束时启动宿主；升级时必须删除旧 XDG autostart
  文件与旧的 `plasma-plasmashell.service.wants` 启用链接。服务单元保留供
  `eyes show` 按需启动。
- `packaging/eyes-desktop.desktop` 是标准应用目录入口，名称固定为 Eyes，安装后必须使用
  安装前缀下 `bin/eyes` 的绝对路径，使应用菜单、桌面快捷方式和任务栏固定都能直接显示
  Eyes。见 ADR-012。

## 环境与构建

浏览器调试台需要 Node.js，首次执行 `npm ci` 安装固定的 Rive WASM 包。首轮桌面构建会下载校验固定版本的 Rive / Qt 桥接源码；运行时不访问 CDN。Qt 私有头文件升级后须重建 native plugin。

KDE 桌面版需要 Plasma 6 Wayland、CMake、Ninja，以及 Qt 6 Base/Declarative/WebSockets/ShaderTools。Arch Linux 当前验证组合包括：

```bash
sudo pacman -S --needed cmake ninja qt6-base qt6-declarative \
  qt6-websockets qt6-shadertools plasma-workspace
```

## 验证顺序

修改后至少运行：

```bash
npm test
npm run check
npm run desktop:build
```

涉及安装、KWin、自启动或壁纸渲染时，再运行：

```bash
npm run desktop:install
eyes status
```

GPU 改动再运行 `npm run desktop:test`。光标桥修改时先停止桌面后台，再运行 `npm run desktop:cursor:test`；它在独立 D-Bus 和临时运行目录测试真实后台，仍需独占本机桥接端口。跟随 Agent 的改动运行 `npm run desktop:agent:test`，同样需要先停止真实宿主。使用 `/usr/lib/qt6/bin` 下的 Qt 6 工具（其他发行版可设置 `QT6_BIN_DIR`）；本机 PATH 中同名 `qmllint`、`qmltestrunner` 可能指向 Qt 5。

涉及输出尺寸或像素密度时，运行 `npm run desktop:hidpi:test`。它使用实际 X11 / XWayland 窗口；Qt 6.12 的离屏高 DPI 截图有独立复现的问题，不能据其裁切画面判断 Rive 失败。原生目标尺寸必须包含窗口实际像素比（`Window.devicePixelRatio`，缺失时 `Screen.devicePixelRatio`），并映射回相同逻辑构图。

主桌面不曝光 QML 测试窗口时，使用隔离的虚拟 KWin 运行完整 `tests/qml`，不要用 offscreen 结果替代 GPU 回归。壁纸生命周期使用 `npm run desktop:wallpaper:test`；它和光标/活动测试一样需要先停止真实宿主以独占桥接端口。

`npm run desktop:wallpaper:rig` 在嵌套 Plasma 会话里验证真实挂载/恢复链路（`tools/wallpaper-rig.sh`）：自己拉起虚拟 KWin、plasmashell 与独立 D-Bus，不碰用户会话。写临时脚手架必须满足三条硬规则，否则会重演 2026-11-10 的事故（5 个孤儿截图脚本无限循环、19 万次 spectacle 崩溃把 systemd --user 撑到 10 万个单元、拖垮整机负载）：

- 循环必须有界：截图重试有上限、有间隔，失败即退出，不得写成 `while :; do ...; done`。
- 必须有全局退出路径：正常结束、失败、Ctrl-C、被 kill 都走同一个 cleanup，一次中断不得绕过它。
- 必须自己收干净进程：任何后台进程都要能被 cleanup 回收，不得依赖父进程退出时的自动收割；孤儿进程会被 systemd --user 收养并长期累积。

工具自身的实现约束同样源于事故：`kwin_wayland` 必须带 `--virtual`（否则与用户会话争用 DRM master）和 `--no-lockscreen`（嵌套会话没有 session manager，KWin 会以锁定模式启动、自己拉起 `kscreenlocker_greet`，锁屏界面盖住整个桌面，截图只能拍到模糊登录框）；不能假设 `dbus-run-session` 能拉起 `kactivitymanagerd`（其 D-Bus 激活依赖 systemd1，独立会话上必然失败，缺了它 plasmashell 会 abort）；`xdg-desktop-portal-kde` 同样要手动拉起（systemd 激活不可用），否则走 portal 的截图请求会一直等。rig 的基线会先把桌面壁纸固定成一张确定的自带壁纸，否则 `org.kde.image` 的 Image 为空、Plasma 退回自带默认壁纸，挂载前后两张图看起来一样，看不出挂载到底有没有生效；rig 最后会自动比对基线/挂载/恢复三张图：挂载后必须有可见差异，恢复后必须与基线逐像素一致。

临时脚本里再强调两条：`qdbus6` 等 D-Bus 调用必须带超时（桌面卡住时不会自己返回）；`pkill -f` 匹配到的可能正是自己那条命令行，要按 `/proc/<pid>/cmdline` 精确匹配。

真实桌面验证应确认：壁纸层位于普通窗口下方；输入完全穿透；全局光标可驱动视线与高光；
`complete` 自动淡出；安装后没有 XDG autostart 文件、用户服务为 disabled/inactive，
应用菜单中可找到 Eyes 并可创建桌面快捷方式。不要用渲染截图替代以下自动回归：

- 所有表情可连续收敛并适配极端屏幕比例。
- 单 / 双眨眼时序正确。
- 开心双眼保持等厚弯带。
- Rive 主面光中心按上下样条之间的真实曲面投影，并使用真实眼形裁切，继承眼形旋转与开合，静止时不巡游；参考渲染器保留完整曲面密度投影。次级反光按低亮度节奏同向流动，不独立旋转或随机抖动。
- 注意力会改变近侧眼形、眼距、倾斜和高光，并完整留在眼面内。

## 修改原则

- 视觉调整优先修改连续的 pose、spring 和 light 参数，不在宿主层打补丁。
- 修改表情或高光语义时，同时更新 `README.md`、`docs/MOTION.md`、Rive 素材与相关测试。更新样条移植时同步固定版本、MIT 版权和上游一致性测试。选型与兼容限制见 ADR-005；Rive CLI / 编辑器不是开源运行时，不把它们声明为完全开源工具链。
- 不提交 `build/`、Python 缓存、运行日志、编辑器配置或机器相关路径。
- 不引入凭据、个人 token、壁纸内容或其他用户数据。
- 调试台静态服务必须继续只监听 `127.0.0.1`。
