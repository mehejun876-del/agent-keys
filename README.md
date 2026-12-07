# Agent Keys

A static web prototype of a Codex Micro-style agent keypad. Key 1 shows whether Codex, Grok Bot, or Gemini is busy; the other keys are simulated. There is no backend and no build step.

- **Run:** open `index.html` in Edge or Chrome 113+.
- **Live demo:** https://mehejun876-del.github.io/agent-keys/
- **Built with Grok Build and Grok Bot.**

---

# Agent Keys · 网页原型

Windows 桌面小软件「Agent Keys」的**设计草图**：一个简约窗口，里面是一块按 OpenAI × Work Louder「Codex Micro」做的按键板。1 号键显示当前正在工作的 AI agent。只做了网页，没有桌面封装。

整块键盘画成简洁规整的矢量线条图（动画版），画法照用户自己的 clamshell-assistant 和一款私有配套键盘应用的菜单栏图标。之前试过的写实 3D 版已经停掉、从仓库里删了。

![默认态](docs/01-default-idle.png)

## 怎么打开

1. 下载或克隆本仓库。
2. 双击 `index.html`，用 Edge 或 Chrome 打开。
   - 不用联网，也不用装任何东西：没有框架、没有构建、没有 CDN，也没有第三方库。
3. 窗口最下面淡灰色的三排小字是**模拟面板**，鼠标移上去才看得清，用来手动切换「哪个 agent 在工作、处于什么状态」。
4. 地址后面加 `#codex`、`#grokBot/waiting` 这类写法，可以直接打开某个状态。

需要 Edge / Chrome 113 及以上（用到 Canvas 的 `roundRect`、`createConicGradient`）。

## 画法：简洁的线条图

`js/line.js` 用 2D Canvas 画整块键盘（状态和按键逻辑在 `js/app.js`）。画法照用户自己项目里的风格：

- 规整的圆角形状、统一粗细的圆头墨线、实心墨色块，没有手绘抖动；
- 2.5D：外壳、每颗键帽、旋钮底下都有一块往下错开的“厚度”；
- 旋钮的斜切面用 16% 墨色实块表示（对应 clamshell 屏幕那块 0.30 半透明填充）；
- 点亮的 agent 键顶面平涂对话颜色，没点亮的中间是蓝紫色圆点；
- 底光是外壳外面一圈柔和的光晕，录音时变成绕圈跑的一段。

**默认态（没有任务）** 就是 Codex Micro 的样子：

- agent 键是空白键帽，中间一颗未点亮的蓝紫色 LED 圆点，1 号键也一样；
- 命令键是官方键帽上的简约线条图标：⚡ 快速、✓ 批准、✕ 拒绝、↗ 新对话继续、🎤 麦克风（2U）、Codex 键（云朵 + `>_`）；
- 旋钮是半边斜切加刻度线，摇杆是黑色圆帽，触摸键是黑色圆盘，旁边三颗频道灯；
- 1 号键切换动画里代表“默认键盘”的图标，换成了 Codex Micro 的简约小图：方形机身，里面是 4×4 排布（旋钮圆圈、空心 agent 键、摇杆圆点、实心命令键、触摸键小点、2U 麦克风键），不再是 MG75 里那个横向的笔记本键盘。

**按键反馈：**

- 按下：键帽往下沉、厚度变薄，顶面略缩，图标轻轻一压；
- 松手：弹簧回弹（略冲过头再落回），外面亮一圈细线光环；
- 鼠标移上去：键帽抬起一点、轮廓略加粗（约 0.12 秒缓动）。

## 1 号键与切换动画

| 状态 | 1 号键外观 |
|---|---|
| 没有任务 / 其他没有专属设计的 agent | 原样：和别的磨砂键一样，中间是未点亮的蓝紫色圆点；灯光不变 |
| Codex | Codex 蓝（RGB 0,175,255），白色八角云 + `>_` 提示符，落地后光标眨一下 |
| Codex 远程（`remote: true`） | 同上，换成紫蓝色（110,95,255） |
| Grok Bot | 琥珀色（255,165,0）。图标按用户给的 Grok Bot 头像重画：白色圆润的团子脸，两只略斜的黑色竖椭圆眼睛（不是 xAI 的 Grok 标志）。小动作：落地 2.9 秒后每 3.6 秒眨一次眼，每三次里有一次连眨两下；偶尔往旁边瞄一眼；身体轻轻呼吸。矢量稿在 `assets/grokbot.svg` |
| Gemini | 蓝→紫→粉→金的渐变极光在键帽里旋转，中间是白色四角星，落地时旁边闪一颗小星 |

**图标切换**（`js/sketch.js`，空闲↔任一 agent、agent↔agent 都一样）：

1. 0～0.40 秒，旧图标收笔：里面的细节线条先收回去，外轮廓从左上角起笔处往回擦掉，实心部分褪掉，整体压扁一点。
2. 0.30～0.80 秒，新图标描线：外轮廓一笔描出来。描线的同时，轮廓形状按弹簧曲线从旧形状流向新形状（192 条半径的弹簧形变）。
3. 0.55～0.90 秒，新细节一笔笔长出来，实心部分随后填上。
4. 落地：一圈细线光环扩散，加上每个图标自己的小动作。

**键帽颜色和底光跟着走：**

- 从空闲进入 agent：颜色从键帽中心按弹簧铺开，形状是圆角方块。
- agent 之间直接切换：颜色先往中心收一圈（始终比图标大），在中点换成新 agent 的颜色和名字，再重新铺开。
- 回到默认态：颜色收回中心，键盘图标描出来后淡掉，1 号键回到原样。

**整块板跟着动：**

- 一圈细线光环从 1 号键往外扩：半径按 `1-(1-u)³` 长大，透明度按 `(1-u)²` 淡出，同 clamshell 的 drawHalo。
- 其它键按离 1 号键的距离依次轻轻弹一下（clamshell 的 easePortPop），外面亮一圈 agent 色细线。
- 外壳边缘跑一圈 agent 色的光，底光随后换成 agent 的颜色。

亮度节奏照搬 MG75：

- 工作中：先满亮 0.35 秒，然后慢呼吸。
- 等待批准、出错：快脉冲，图标轻摇或抖动。
- 完成：常亮 12 秒，再用 48 秒渐暗。
- 重连中：每秒闪 4 次。

其它键始终保留自己的颜色，不被 1 号键的 agent 颜色覆盖。没有额外的数字显示。

## 每个键做什么

布局按官方图：4×4 格，13 个机械键 + 旋钮 + 摇杆 + 触摸键。

| 位置 | 键 | 点击效果 | 真/模拟 |
|---|---|---|---|
| 第 1 行第 1 格 | 旋钮 | 点按：推理强度 低→中→高→超高 循环；鼠标滚轮：来回转；长按 0.6 秒：「打开设备设置」 | 模拟（只有文字反馈和旋转动画） |
| 第 1 行第 2 格 | **1 号键** | 显示当前在工作的 agent（见下一节）。点击：「切到 xx 窗口」；350 毫秒内点两次：「切到并前置」 | 模拟（不会真的切窗口） |
| 第 1 行第 3 格、第 2 行 | 2～6 号 agent 键 | 跟随对话，按官方五种颜色亮灯：白=空闲、蓝=思考中、绿=完成有未读、琥珀=需要确认、红=出错；不亮=未分配。点击选中该对话（选中的键呼吸闪烁）；点未分配的键=新开对话；点「完成」的键会变成已读（白色）。思考中的对话 5～7 秒后自动变完成 | 模拟 |
| 第 1 行第 4 格 | 摇杆 | 拖动，松手弹回。上=计划模式开关、右=前进、下=侧栏开关、左=后退（官方默认映射） | 模拟 |
| 第 3 行 | ⚡ 快速模式 | 开/关，键帽上的小灯和图标变琥珀色 | 模拟 |
| | ✓ 批准 | 先处理 1 号键 agent 的「等待批准」→ 回到工作中；否则处理对话里需要确认的那个 | 模拟 |
| | ✕ 拒绝 | 同上，拒绝后 agent 换办法继续 / 对话回到空闲 | 模拟 |
| | ↗ 新对话继续 | 把选中的对话放到一个空的 agent 键上继续（变思考中） | 模拟 |
| 第 4 行第 1 格 | 触摸键 | USB → 蓝牙 1 → 2 → 3 循环，左边三颗小灯显示频道，底光闪一下 | 模拟 |
| 第 4 行 2U 长键 | 🎤 麦克风 | 按住说话：底光变海绿色绕圈跑；松开：白光绕圈（识别中）→ 白光常亮（可以发送）。350 毫秒内按两次 = 免手持录音，再按一次停止 | 模拟（不会用麦克风） |
| 第 4 行最右 | Codex 键（发送） | 把输入发给 1 号键的 agent（变工作中）；没有 agent 时发给选中的对话 | 模拟 |

窗口右上角的 — ▢ ✕ 只是装饰。

## 状态接口（将来怎么接入）

页面只认一个入口，模拟面板也只是在调用它：

```js
AgentKeys.setAgentState({
  agent: 'codex',       // 'codex' | 'grokBot' | 'gemini' | 其它任意字符串 | null（没有任务）
  status: 'working',    // 'working' | 'idle' | 'completed' | 'waiting' | 'error' | 'unknown' | 'reconnecting'
  remote: false,        // 只对 codex 有用：远程会话用紫蓝色
});
AgentKeys.state;        // 读当前状态
AgentKeys.setChat(2, 'thinking');  // 2～6 号键的对话状态（原型内部用）：idle/thinking/done/input/error/off
```

状态种类与一款私有配套键盘应用一致。`idle` 和 `unknown` 会让 1 号键回到原样。

将来接入的大致做法：桌面壳（例如 WebView2）在本机跑一个状态读取器（它读 Codex 会话日志 / `codex.db`、反重力、Grok Bot 的状态），每次状态变化把结果推给网页，网页调用 `window.AgentKeys.setAgentState(...)`。平台可以这样对应：`codexLocal` → `codex`，`codexRemote` → `codex` + `remote: true`，`grokBot` → `grokBot`，`antigravity`（Google 反重力，Gemini 系）→ `gemini`，`awsQuick` → 其它（1 号键保持原样）。同时有多个 agent 时 1 号键只能显示一个，优先级（建议：等待/出错 > 工作中 > 完成）留给正式版决定。

## 参考了什么

| 来源 | 用在哪 |
|---|---|
| a private companion keyboard app | 1 号键线条图标（192 条半径的外轮廓、弹簧形变、压扁回弹、落地光环和各图标小动作；在它的基础上加了“旧图标收笔、新图标描线”，默认键盘图标换成了 Codex Micro）；各 agent 的工作、完成、等待、出错颜色与呼吸/快脉冲曲线；完成后 12+48 秒渐暗；灯效对照和“保留各键本地颜色”的思路；`tools/sheet.html` 的对照表行和帧数 |
| [clamshell-assistant](https://github.com/mehejun876-del/clamshell-assistant) | 整块键盘的画法：统一线宽墨线、实心墨块、半透明填充、细线光环；缓动与弹簧、分段时间轴 |
| Grok Bot 头像 | Grok Bot 图标按用户发来的头像重画，矢量稿在 `assets/grokbot.svg` |

## Codex 键盘外观核对

**结论：已核对。** OpenAI 发布的 AI agent 键盘就是与 Work Louder 合作的 **Codex Micro**（限量，230 美元）。

- 13 个机械键 + 1 个触摸键 + 1 个旋钮 + 1 个摇杆；6 个磨砂 agent 键，6 个命令动作（快速模式、批准、拒绝、新对话继续、按住说话、发送），麦克风是 2U 长键压在两个轴上。
- 排布（官方产品图）：第 1 行 旋钮 / agent / agent / 摇杆；第 2 行 4 个 agent；第 3 行 ⚡ ✓ ✕ ↗；第 4 行 触摸键 / 麦克风 2U / Codex 键。
- 外观：磨砂半透明浅灰外壳带 RGB 底光，银色铝板，白色 PBT 命令键，磨砂透光 agent 键（未亮时能看到蓝紫色圆点），黑色摇杆帽，银色斜切旋钮。
- 灯光：agent 键 白=空闲、蓝=思考中、绿=完成未读、琥珀=需要输入、红=出错、不亮=未分配，选中的键呼吸；录音时海绿色光绕键盘跑，识别时白光绕圈，准备好后白色常亮。
- 原型的取舍：没有使用官方图片和标志，全部用 CSS/SVG 重画；铝板上的印字换成了自己的文字；官方“旋钮菜单打开时旁边的 agent 键亮红色”这一条没做，因为那个位置是 1 号键。

来源：

- OpenAI Supply Co. 产品页：https://openai.com/supply/co-lab/work-louder/
- ChatGPT 帮助文档 Codex Micro：https://learn.chatgpt.com/docs/features/codex-micro
- The Verge 报道（2026-07-15）：https://www.theverge.com/ai-artificial-intelligence/965901/openai-hardware-codex-micro-launch
- Work Louder 产品页：https://www.worklouder.cc/codex-micro

## 验证

`node tools/check.mjs` 会用无头 Chrome 打开页面，然后：

- 用真实鼠标事件点每一个键，调用 `setAgentState` 切各个状态；
- 检查悬停能不能命中按键；
- 拍各个状态和切换中途的截图。

截图存到 `docs/`，结果写到 `docs/check-result.txt`。切换中途的画面是冻结时钟后截的（`AgentKeys.freezeClock`），所以每次都是同一帧。

截图：

- 默认态：`01-default-idle`
- 各 agent：`02-codex-working`、`03-grokbot-working`、`04-gemini-working`、`05-other-agent`（没有专属设计，1 号键保持原样）
- 状态：`06-codex-waiting/error/completed`、`07-example-chats`（2～6 号键跟随对话）、`08-mic-recording`
- 切换中途：
  - `09a/09b-codex-to-grok`（agent 之间）
  - `10a/10b-idle-to-codex`（空闲 → agent）
  - `11a/11b/11c-codex-to-gemini`（agent 之间）
  - `12a/12b-gemini-to-idle`（agent → 空闲）

只在 Linux 的无头 Chrome 上跑过，**没有在 Windows 实机上打开过**。

## 已知不足

- 全部是模拟：不会切换真实窗口、不用麦克风、不连硬件。
- 只在 Linux 无头 Chrome 上验证过。Windows 上的字体（Segoe UI / 微软雅黑）和显示效果没实际看过。
- 窗口大小是固定的（660 px 宽），没有做缩放适配。
- 1 号键一次只显示一个 agent，多个 agent 同时工作时的优先级没做。
- 完成状态按 MG75 的真实时长要 60 秒才回到原样，演示时可以直接点「空闲」。
