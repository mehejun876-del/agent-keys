// Agent Keys 原型：状态与按键逻辑。画面由 js/line.js（简洁线条图）负责，
// 页面上的按钮是透明的点击区域，line.js 每帧把它们对齐到画出来的按键位置。
// 灯光节奏照搬 a private companion keyboard app；
// 弹簧照搬 clamshell-assistant（z=0.7, w=10）；1 号键的简笔画切换见 js/sketch.js。

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
// 时钟：截图脚本可以用 AgentKeys.freezeClock(秒) 把动画停在某一帧，freezeClock(null) 恢复
let frozenAt = null;
const now = () => frozenAt ?? performance.now() / 1000;
window.akNow = now;

function spring(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const z = 0.7, w = 10, wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * x) * (Math.cos(wd * x) + (z * w) / wd * Math.sin(wd * x));
}
const smooth = x => { const t = Math.min(Math.max(x, 0), 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// 给 line.js 读的每帧画面状态
const view = {
  keys: {},            // 1～6 号键灯：{ c: [r,g,b], a }
  key1: { fill: 0, color: [255, 255, 255], a: 1, aurora: 0, label: '' },
  glow: { c: [255, 255, 255], a: 0.35, moving: false, flash: 0 },
  press: new Map(),    // 按钮元素 → { down, at }
  knob: 0, stick: [0, 0], fast: false, mic: false, conn: 0,
  fx: [],              // 一次性的线条效果：{ type: 'ring'|'wave', el, c, at, dir }
};

// ---------- 反馈 ----------
let fbTimer;
function say(text, simulated = true) {
  const fb = $('#feedback');
  fb.classList.add('swap');
  clearTimeout(fbTimer);
  fbTimer = setTimeout(() => {
    $('#fbText').textContent = text;
    $('#fbSim').hidden = !simulated;
    fb.classList.remove('swap');
  }, 140);
}

// ---------- 1 号键：当前 agent 状态（对外接口） ----------
// 状态种类：working / idle / completed / waiting / error / unknown / reconnecting
// 颜色来自 a private companion keyboard app 的灯效；Gemini 的完成/等待/出错借用反重力（Antigravity）那一组。
const AGENT_COLORS = {
  codex:       { working: [0, 175, 255],  completed: [0, 235, 110], waiting: [255, 180, 0], error: [255, 20, 20],  reconnecting: [255, 180, 0] },
  codexRemote: { working: [110, 95, 255], completed: [0, 210, 255], waiting: [255, 180, 0], error: [255, 30, 90],  reconnecting: [255, 180, 0] },
  grokBot:     { working: [255, 165, 0],  completed: [45, 255, 95], waiting: [255, 180, 0], error: [255, 20, 20],  reconnecting: [255, 180, 0] },
  gemini:      { working: [155, 114, 203], completed: [0, 255, 175], waiting: [255, 180, 0], error: [255, 25, 45], reconnecting: [255, 180, 0] },
};
const AGENT_NAMES = { codex: 'Codex', grokBot: 'Grok Bot', gemini: 'Gemini' };
const STATUS_NAMES = { working: '工作中', idle: '空闲', completed: '已完成', waiting: '等待批准', error: '出错', unknown: '状态未知', reconnecting: '重连中' };
const HOLD = 12, FADE = 48;   // 完成：常亮 12 秒 + 指数渐暗 48 秒（MG75）

const current = { agent: null, status: 'idle', remote: false, since: 0 };
const key1 = $('#key1');

// 简笔画切换：idle 时图标是 MG75 菜单栏里的“键盘”，agent 时是 Codex / Grok Bot / Gemini
const art = { from: null, to: null, icon: null, completion: false, start: -10, pose: null, out: false, fillFrom: 0, fillTo: 0, fillAt: -10 };

function setAgentState({ agent = null, status = 'working', remote = false } = {}) {
  const prevShown = shownAgent(), prevStatus = current.status;
  Object.assign(current, { agent: agent || null, status, remote, since: now() });
  const shown = shownAgent();
  key1.dataset.agent = shown || '';
  if (shown !== prevShown) {
    const fromIcon = prevShown || 'keyboard', toIcon = shown || 'keyboard';
    Object.assign(art, {
      from: art.pose || Sketch.pose(fromIcon), to: Sketch.pose(toIcon), icon: toIcon, start: now(),
      completion: !shown && prevStatus === 'completed', out: !shown, appear: !prevShown, swap: !!(shown && prevShown), prevLabel: view.key1.label,
      fillFrom: view.key1.fill, fillTo: shown ? 1 : 0, fillAt: now(),
    });
    if (shown && !prevShown) view.key1.color = [...agentColor()];   // 从空闲进来：直接用新 agent 的颜色铺开，不从上一个 agent 的颜色过渡
    const c = shown ? agentColor() : [255, 255, 255];
    view.fx.push({ type: 'wave', c: shown === 'gemini' ? [155, 114, 203] : c, at: now(), dir: shown ? 'in' : 'out' });
  }
  syncSimPanel();
}

function agentColor() {
  const set = current.agent === 'codex' && current.remote ? AGENT_COLORS.codexRemote : AGENT_COLORS[shownAgent()];
  return set[current.status];
}

// 只有 Codex / Grok Bot / Gemini 有专属设计，且只在有事可显示时才接管 1 号键
function shownAgent() {
  const { agent, status } = current;
  if (!AGENT_COLORS[agent] || agent === 'codexRemote') return null;
  return ['working', 'waiting', 'error', 'completed', 'reconnecting'].includes(status) ? agent : null;
}

// 亮度曲线来自 a private companion keyboard app
function key1Pulse(t) {
  const e = t - current.since;
  switch (current.status) {
    case 'working':
      if (e < 0.35) return 1;
      return 0.2 + 0.8 * Math.pow((Math.sin((e - 0.35) * 1.4 * Math.PI + Math.PI / 2) + 1) / 2, 1.25);
    case 'waiting': case 'error':
      return 0.1 + 0.9 * (Math.sin(t * 4 * Math.PI) + 1) / 2;
    case 'reconnecting':
      return (t % 0.25) < 0.125 ? 1 : 0;
    case 'completed':
      if (e <= HOLD) return 1;
      return e - HOLD >= FADE ? 0 : Math.pow(1 - (e - HOLD) / FADE, 1.6);
  }
  return 1;
}

// 1 号键图标画到 #sketch（透明背景），line.js 把它贴到键帽上
const sketchCanvas = $('#sketch'), sk = sketchCanvas.getContext('2d');
const INK = [58, 62, 70], WHITE = [255, 255, 255];
function drawSketch(t) {
  const W = sketchCanvas.width;
  sk.setTransform(1, 0, 0, 1, 0, 0);
  sk.clearRect(0, 0, W, W);
  const shown = shownAgent();
  const elapsed = t - art.start, total = Sketch.TOTAL + (art.out ? 0.35 : 0);
  const moving = elapsed < total;
  // 回到默认态时，Codex Micro 小图标淡掉之后 LED 圆点才淡入，两者不叠在一起
  view.key1.dotA = art.out && moving ? smooth((elapsed - Sketch.TOTAL) / 0.35) : 1;
  if (!moving && !shown) { art.pose = null; return; }
  sk.translate(W / 2, W * 0.46);
  const s = W / 34;              // 34 pt 宽的画布铺满键帽顶面
  sk.scale(s, -s);
  if (current.status === 'error' && shown) sk.translate(0.6 * Math.sin(t * 40) * Math.max(0, 1 - (t - current.since) / 0.8), 0);
  if (moving) {
    const k = Math.min(elapsed / Sketch.DURATION, 1);
    const col = art.out ? mix(WHITE, INK, smooth(k / 0.7)) : art.appear ? mix(INK, WHITE, smooth(k / 0.5)) : WHITE;
    let alpha = 1;
    if (art.appear) alpha = smooth(elapsed / 0.12);
    if (art.out) alpha = 1 - smooth((elapsed - Sketch.TOTAL) / 0.35);
    art.pose = Sketch.frame(sk, art.from, art.to, art.icon, art.completion, Math.min(elapsed, Sketch.TOTAL), { color: `rgb(${col.map(Math.round)})`, alpha });
    return;
  }
  // 静止：工作中每 2.6 秒重放一次落地小动作（光环、光标眨眼、Grok 眨眼、Gemini 闪光）
  art.pose = Sketch.pose(shown);
  const cyc = (t - current.since) % 2.6;
  const glow = current.status === 'working' && cyc < Sketch.TAIL ? { icon: shown, g: cyc / Sketch.TAIL } : null;
  const rot = current.status === 'waiting' ? 0.14 * Math.sin(t * 2 * Math.PI) : 0;
  // Grok Bot 的小动作：落地 2.9 秒后开始每 3.6 秒眨一次眼（每三次里有一次连眨两下），偶尔往旁边瞄一眼，身体轻轻呼吸
  let blink = 0, look = 0, breathe = 1;
  if (shown === 'grokBot') {
    const be = t - current.since - 2.9, bt = be < 0 ? -1 : be % 3.6, nth = Math.floor(Math.max(0, be) / 3.6) % 3;
    const one = (x, a) => Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (x - a) / 0.16))));
    blink = Math.max(one(bt, 0), nth === 2 ? one(bt, 0.24) : 0);
    const lt = (t - current.since) % 7.2;
    look = lt > 4.2 && lt < 5.6 ? Math.sin(Math.PI * (lt - 4.2) / 1.4) : 0;
    breathe = 1 + 0.018 * Math.sin((t - current.since) * 2 * Math.PI / 2.4);
  }
  Sketch.draw(sk, art.pose, { color: '#fff', glow, bodyRotation: rot, blink, look, bodyScale: breathe });
}

// ---------- 2～6 号键：跟随对话（官方 Codex Micro 的五种状态色） ----------
const CHAT = {
  idle:     { c: [255, 255, 255], n: '空闲' },
  thinking: { c: [40, 120, 255],  n: '思考中' },
  done:     { c: [40, 220, 110],  n: '已完成，有未读' },
  input:    { c: [255, 176, 0],   n: '需要你确认' },
  error:    { c: [255, 40, 40],   n: '出错' },
  off:      { c: null,            n: '未分配' },
};
// 默认没有任务：2～6 号键全部未分配（官方默认外观）。模拟面板里的“示例对话”会填上几个。
const chats = { 2: {}, 3: {}, 4: {}, 5: {}, 6: {} };
const EXAMPLE_CHATS = { 2: ['修登录 bug', 'thinking'], 3: ['写周报', 'done'], 4: ['重构支付模块', 'input'], 5: ['整理文档', 'idle'], 6: [null, 'off'] };
function loadChats(example) {
  for (const n in chats) {
    const [title, status] = example ? EXAMPLE_CHATS[n] : [null, 'off'];
    chats[n].title = title; setChat(n, status);
  }
  selected = example ? 2 : 0;
}
let selected = 0;
const IDLE_A = 0.55;
const keyEls = Object.fromEntries($$('.agent').map(el => [el.dataset.key, el]));

function setChat(n, status) {
  const ch = chats[n];
  clearTimeout(ch.timer);
  ch.status = status;
  if (status === 'thinking') ch.timer = setTimeout(() => setChat(n, 'done'), 5000 + Math.random() * 2000);
}

// ---------- 逐帧 ----------
let last = now();
function tick() {
  const t = now(), dt = Math.min(0.1, t - last);
  last = t;
  const k = 1 - Math.exp(-dt / 0.14);
  const shown = shownAgent();

  for (let n = 1; n <= 6; n++) {
    let color = null, a = 0, follow = false;
    if (n === 1) {
      if (shown) {
        color = agentColor(); a = key1Pulse(t); follow = true;
        if (current.status === 'completed' && t - current.since >= HOLD + FADE) setAgentState({ agent: null, status: 'idle' });
      }
    } else {
      const ch = chats[n];
      color = CHAT[ch.status].c;
      if (color) {
        follow = n === selected;
        a = follow ? 0.25 + 0.75 * (Math.sin(t * 2 * Math.PI / 1.6) + 1) / 2 : IDLE_A + 0.25 * (ch.status !== 'idle');
      }
    }
    const L = view.keys[n] ??= { c: color ? [...color] : [255, 255, 255], a: 0 };
    if (color) L.c = mix(L.c, color, k);
    L.a = follow ? a : L.a + (a - L.a) * k;    // 脉冲跟手，开关灯时缓动
  }

  // 1 号键颜色铺开的进度（弹簧），以及 agent 色
  const fe = (t - art.fillAt) / 0.9;
  view.key1.fill = art.fillFrom + (art.fillTo - art.fillFrom) * (art.fillTo > art.fillFrom ? spring(fe) : smooth(fe / 0.6));
  // agent 之间直接切换：颜色先往中心收一圈（不小于图标）、再重新铺开（跟着旧图标收笔、新图标描线），名字在中点换
  const se = t - art.start, swap = art.swap && se < Sketch.DURATION;
  view.key1.swapping = swap;   // line.js：切换中不露出默认态的 LED 圆点
  if (swap) view.key1.fill *= 1 - 0.32 * Math.sin(Math.PI * Math.min(1, se / 0.8));
  if (shown) {
    const kc = swap ? (se < 0.4 ? 0 : 1 - Math.exp(-dt / 0.05)) : k;
    view.key1.color = mix(view.key1.color, agentColor(), kc); view.key1.a = key1Pulse(t);
    view.key1.label = swap && se < 0.4 ? art.prevLabel : AGENT_NAMES[shown];
  }
  view.key1.aurora += ((shown === 'gemini' && current.status === 'working' ? 1 : 0) - view.key1.aurora) * k;
  drawSketch(t);

  // 底光：录音/处理优先；否则跟随 1 号键 agent 的颜色，空闲时淡白
  if (!voice.mode) {
    view.glow.c = mix(view.glow.c, shown ? view.keys[1].c : WHITE, k);
    view.glow.a = shown ? 0.3 + 0.5 * view.keys[1].a : 0.35;
  }
  view.knob = knob.from + (knob.to - knob.from) * spring((t - knob.at) / 0.6);
  if (!drag) view.stick = stickBack.map(v => v * (1 - spring((t - stickBack.at) / 0.6)));
  view.fx = view.fx.filter(f => t - f.at < 2.5);
  requestAnimationFrame(tick);
}

// ---------- 按键行为 ----------
let lastAgentTap = { n: 0, t: 0 };
function onAgentKey(n) {
  const t = now();
  const double = lastAgentTap.n === n && t - lastAgentTap.t < 0.35;   // 官方：350 毫秒内按两次 = 切换并把窗口带到前台
  lastAgentTap = { n, t };
  if (n === 1) {
    const shown = shownAgent();
    if (shown) say(`${double ? '切到并前置' : '切到'} ${AGENT_NAMES[shown]} 窗口（${STATUS_NAMES[current.status]}）`);
    else if (current.agent) say('有 agent 在工作，但没有专属外观，1 号键保持原样');
    else say('现在没有 agent 在工作');
    return;
  }
  const ch = chats[n];
  selected = n;
  if (ch.status === 'off') {
    ch.title = '新对话';
    setChat(n, 'idle');
    say(`${n} 号键：新开一个对话`);
    return;
  }
  if (ch.status === 'done') setChat(n, 'idle');
  say(`${double ? '切到并前置' : '切到'}「${ch.title}」· ${CHAT[ch.status].n}`);
}

function targetChat(status) {
  if (chats[selected]?.status === status) return selected;
  const hit = Object.keys(chats).find(n => chats[n].status === status);
  return hit ? +hit : null;
}

const commands = {
  fast() {
    view.fast = !view.fast;
    say(`快速模式：${view.fast ? '开' : '关'}`);
  },
  approve() {
    if (shownAgent() && current.status === 'waiting') {
      setAgentState({ ...current, status: 'working' });
      return say(`已批准 ${AGENT_NAMES[current.agent]} 的请求，继续工作`);
    }
    const n = targetChat('input');
    if (!n) return say('没有等待批准的请求');
    selected = n; setChat(n, 'thinking');
    say(`已批准「${chats[n].title}」，继续执行`);
  },
  decline() {
    if (shownAgent() && current.status === 'waiting') {
      setAgentState({ ...current, status: 'working' });
      return say(`已拒绝，${AGENT_NAMES[current.agent]} 换个办法继续`);
    }
    const n = targetChat('input');
    if (!n) return say('没有可以拒绝的请求');
    selected = n; setChat(n, 'idle');
    say(`已拒绝「${chats[n].title}」的请求`);
  },
  continue() {
    const src = chats[selected];
    if (!src || src.status === 'off') return say('先选一个对话');
    const free = Object.keys(chats).find(n => chats[n].status === 'off') ?? Object.keys(chats).find(n => chats[n].status === 'idle' && +n !== selected);
    if (!free) return say('没有空的 agent 键');
    chats[free].title = `${src.title}（续）`;
    setChat(free, 'thinking');
    selected = +free;
    say(`「${src.title}」在 ${free} 号键的新对话里继续`);
  },
  send() {
    if (voice.mode === 'ready') setVoice(null);
    if (current.agent && AGENT_NAMES[current.agent]) {
      setAgentState({ ...current, status: 'working' });
      return say(`发送给 ${AGENT_NAMES[current.agent]}`);
    }
    const ch = chats[selected];
    if (!ch || ch.status === 'off') return say('先选一个对话，或在下方模拟一个 agent');
    setChat(selected, 'thinking');
    say(`发送到「${ch.title}」`);
  },
};

// 麦克风：按住说话 → 海绿色移动光；松开 → 白色移动光（识别中）→ 白色常亮（可发送）
const voice = { mode: null, hands: false, lastDown: 0, timer: 0 };
function setVoice(mode) {
  voice.mode = mode;
  clearTimeout(voice.timer);
  view.glow.moving = mode === 'record' || mode === 'process';
  view.mic = mode === 'record';
  if (mode === 'record') { view.glow.c = [24, 200, 160]; view.glow.a = 0.9; }
  if (mode === 'process') { view.glow.c = [...WHITE]; view.glow.a = 0.9; voice.timer = setTimeout(() => setVoice('ready'), 1100); }
  if (mode === 'ready') { view.glow.c = [...WHITE]; view.glow.a = 1; say('识别好了，按 Codex 键发送'); }
}
function micDown() {
  const t = now();
  if (voice.mode === 'record' && voice.hands) { voice.hands = false; setVoice('process'); say('停止录音，识别中'); return; }
  if (t - voice.lastDown < 0.35) { voice.hands = true; say('免手持录音中，再按一次停止'); }
  else { voice.hands = false; say('录音中，松开结束'); }
  voice.lastDown = t;
  setVoice('record');
}
function micUp() {
  if (voice.mode === 'record' && !voice.hands) {
    // 双击的第一下会马上松开：稍等一下，看看是不是第二下
    voice.timer = setTimeout(() => { if (!voice.hands && voice.mode === 'record') { setVoice('process'); say('识别中'); } }, 360);
  }
}

// 旋钮：点按切换推理强度，滚轮转动，长按打开设置
const LEVELS = ['低', '中', '高', '超高'];
let level = 1, dialHold = 0, dialLong = false;
const knob = { from: 0, to: 0, at: -10 };
function turnDial(step) {
  level = (level + step + LEVELS.length) % LEVELS.length;
  Object.assign(knob, { from: view.knob, to: knob.to + step * 40, at: now() });
  say(`推理强度：${LEVELS[level]}`);
}
const dial = $('#dial');
dial.addEventListener('pointerdown', () => { press(dial, true); dialLong = false; dialHold = setTimeout(() => { dialLong = true; say('打开设备设置'); }, 600); });
dial.addEventListener('pointerup', () => { press(dial, false); clearTimeout(dialHold); if (!dialLong) turnDial(1); });
dial.addEventListener('pointerleave', () => { press(dial, false); clearTimeout(dialHold); });
dial.addEventListener('wheel', e => { e.preventDefault(); turnDial(e.deltaY > 0 ? 1 : -1); }, { passive: false });

// 摇杆：拖动，松手弹回中心；超过阈值触发方向动作（官方默认映射）
const STICK = { up: '计划模式 开/关', right: '前进', down: '显示/隐藏侧栏', left: '后退' };
const stick = $('#stick');
let drag = null;
const stickBack = Object.assign([0, 0], { at: -10 });
stick.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; stick.setPointerCapture(e.pointerId); });
stick.addEventListener('pointermove', e => {
  if (!drag) return;
  let dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  const r = Math.hypot(dx, dy), max = 16;
  if (r > max) { dx *= max / r; dy *= max / r; }
  Object.assign(drag, { dx, dy });
  view.stick = [dx / max, dy / max];
});
stick.addEventListener('pointerup', () => {
  if (!drag) return;
  const { dx, dy } = drag; drag = null;
  stickBack[0] = view.stick[0]; stickBack[1] = view.stick[1]; stickBack.at = now();
  if (Math.hypot(dx, dy) < 8) return say('拖动摇杆：上/右/下/左');
  const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  say(`摇杆${{ up: '上', right: '右', down: '下', left: '左' }[dir]}：${STICK[dir]}`);
});

// 触摸键：USB → 蓝牙 1 → 2 → 3，底光闪一下
const CONN = ['USB', '蓝牙 1', '蓝牙 2', '蓝牙 3'];
$('#touch').addEventListener('click', () => {
  view.conn = (view.conn + 1) % CONN.length;
  view.glow.flash = now();
  view.fx.push({ type: 'ring', el: $('#touch'), c: view.conn ? [91, 140, 255] : [120, 124, 132], at: now() });
  say(`连接方式：${CONN[view.conn]}`);
});

// 按下/回弹：line.js 根据 view.press 让键帽顶面沉下去，再用弹簧回弹；松开时画一圈细线光环
function press(el, down) {
  const p = view.press.get(el);
  if (!down && !p?.down) return;
  view.press.set(el, { down, at: now() });
  if (!down) {
    const n = el.dataset.key;
    const c = n && view.keys[n]?.a > 0.05 ? view.keys[n].c : [120, 124, 132];
    view.fx.push({ type: 'ring', el, c, at: now() });
  }
}
$$('.key').forEach(el => {
  el.addEventListener('pointerdown', e => {
    press(el, true);
    el.setPointerCapture(e.pointerId);
    if (el.dataset.cmd === 'mic') micDown();
  });
  el.addEventListener('pointerup', () => {
    press(el, false);
    if (el.dataset.cmd === 'mic') return micUp();
    if (el.dataset.key) onAgentKey(+el.dataset.key);
    else commands[el.dataset.cmd](el);
  });
  el.addEventListener('pointercancel', () => press(el, false));
});

// ---------- 模拟面板：只调用 setAgentState ----------
const sim = { agent: null, status: 'working' };
$$('#simAgent button').forEach(b => b.addEventListener('click', () => {
  sim.agent = b.dataset.agent || null;
  setAgentState({ agent: sim.agent, status: sim.agent ? sim.status : 'idle' });
}));
$$('#simStatus button').forEach(b => b.addEventListener('click', () => {
  sim.status = b.dataset.status;
  if (sim.agent) setAgentState({ agent: sim.agent, status: sim.status });
}));
$$('#simChats button').forEach(b => b.addEventListener('click', () => {
  loadChats(b.dataset.chats === 'example');
  $$('#simChats button').forEach(x => x.classList.toggle('on', x === b));
}));
function syncSimPanel() {
  $$('#simAgent button').forEach(b => b.classList.toggle('on', (b.dataset.agent || null) === current.agent));
  $$('#simStatus button').forEach(b => b.classList.toggle('on', !!current.agent && b.dataset.status === current.status));
  $('#simStatus').classList.toggle('disabled', !current.agent);
}


window.AgentKeys = { setAgentState, setChat, now, freezeClock(t) { frozenAt = t; }, get state() { return { ...current }; }, view };

// 地址栏 #codex 或 #grokBot/waiting 可以直接打开某个状态（截图用）
const [hashAgent, hashStatus] = decodeURIComponent(location.hash.slice(1)).split('/');
if (hashAgent && hashAgent !== 'idle') { sim.agent = hashAgent; sim.status = hashStatus || 'working'; }
setAgentState({ agent: sim.agent, status: sim.agent ? sim.status : 'idle' });
art.start = -10; view.key1.fill = art.fillFrom = art.fillTo; art.fillAt = -10; view.fx.length = 0;   // 首屏不播切换
loadChats(false);
$('#simChats [data-chats="none"]').classList.add('on');
requestAnimationFrame(tick);
