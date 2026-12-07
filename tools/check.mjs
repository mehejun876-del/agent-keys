// 用本机 Chrome 无头模式打开原型，点按键、切状态、截图到 docs/。
// 用法：node tools/check.mjs   （需要 google-chrome 或设置 CHROME=路径）
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const chrome = spawn(process.env.CHROME || 'google-chrome', [
  '--headless=new', '--no-sandbox', '--hide-scrollbars', '--remote-debugging-port=9333',
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'ak-'))}`, 'about:blank',
], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));

let targets;
for (let i = 0; i < 50 && !targets; i++) { await sleep(200); targets = await fetch('http://127.0.0.1:9333/json').then(r => r.json()).catch(() => null); }
const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = {};
const errors = [];
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.id && pending[m.id]) { pending[m.id](m); delete pending[m.id]; }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value).join(' '));
});
const send = (method, params = {}) => new Promise(r => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
const js = async expr => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.result?.value;
const shot = async name => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(root, 'docs', name), Buffer.from(r.result.data, 'base64'));
  console.log('截图', name);
};
// 用真实鼠标事件点击（走 pointerdown/pointerup）
async function click(sel, holdMs = 60) {
  // 点击区域如果带 clip-path 就点它的重心，否则点中心
  const [x, y] = await js(`(() => {
    const el = document.querySelector('${sel}'), r = el.getBoundingClientRect();
    const m = [...(el.style.clipPath || '').matchAll(/(-?[\\d.]+)px (-?[\\d.]+)px/g)];
    if (!m.length) return [r.left + r.width / 2, r.top + r.height / 2];
    return [r.left + m.reduce((a, q) => a + +q[1], 0) / m.length, r.top + m.reduce((a, q) => a + +q[2], 0) / m.length];
  })()`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await sleep(holdMs);
  const before = await js(`document.querySelector('#fbText').textContent`);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  // 等反馈文字换掉再检查，最多 4 秒
  for (let i = 0; i < 40; i++) { await sleep(100); if (await js(`document.querySelector('#fbText').textContent`) !== before) break; }
  await sleep(150);
}
const feedback = () => js(`document.querySelector('#fbText').textContent`);
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(ok ? '通过' : '失败', name, detail); };

await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'file://' + join(root, 'index.html') });
await sleep(1200);

await shot('01-default-idle.png');
check('默认态 1 号键没有 agent', await js(`document.querySelector('#key1').dataset.agent === ''`));

for (const [agent, file] of [['codex', '02-codex-working.png'], ['grokBot', '03-grokbot-working.png'], ['gemini', '04-gemini-working.png'], ['other', '05-other-agent.png']]) {
  await js(`AgentKeys.setAgentState({ agent: '${agent}', status: 'working' })`);
  await sleep(1500);
  await shot(file);
  const shown = await js(`document.querySelector('#key1').dataset.agent`);
  check(`setAgentState ${agent} → 1 号键显示`, shown === (agent === 'other' ? '' : agent), `data-agent="${shown}"`);
}
await js(`AgentKeys.setAgentState({ agent: null, status: 'idle' })`);
await sleep(1800);
check('回到默认态', await js(`document.querySelector('#key1').dataset.agent`) === '');
for (const status of ['waiting', 'error', 'completed']) {
  await js(`AgentKeys.setAgentState({ agent: 'codex', status: '${status}' })`);
  await sleep(1400);
  await shot(`06-codex-${status}.png`);
}
// 等待批准 → 按批准键 → 回到工作中
await js(`AgentKeys.setAgentState({ agent: 'grokBot', status: 'waiting' })`);
await sleep(300);
await click('[data-cmd="approve"]');
check('批准键：Grok Bot 等待 → 工作中', await js(`AgentKeys.state.status`) === 'working', await feedback());
await click('#key1');
check('1 号键点击有反馈', /Grok Bot/.test(await feedback()), await feedback());

// 回到空闲，用示例对话测 2～6 号键和命令键
await js(`AgentKeys.setAgentState({ agent: null, status: 'idle' })`);
await click('#simChats [data-chats="example"]');
await sleep(2000);   // 等 1 号键的收尾动画走完
await shot('07-example-chats.png');
await click('[data-key="4"]');
check('agent 键：选中对话', /重构支付模块/.test(await feedback()), await feedback());
await click('[data-cmd="approve"]');
check('批准键：对话待确认 → 执行', /已批准/.test(await feedback()), await feedback());
await click('[data-cmd="decline"]');
check('拒绝键：没有请求时提示', /没有/.test(await feedback()), await feedback());
await click('[data-cmd="fast"]');
check('快速模式键', /快速模式：开/.test(await feedback()), await feedback());
await click('[data-cmd="continue"]');
check('新对话继续键', /继续/.test(await feedback()), await feedback());
await click('[data-cmd="send"]');
check('Codex 发送键', /发送/.test(await feedback()), await feedback());
await click('#dial');
check('旋钮点按', /推理强度/.test(await feedback()), await feedback());
await click('#touch');
check('触摸键', /连接方式/.test(await feedback()), await feedback());
// 摇杆向上拖
const [sx, sy] = await js(`(() => { const r = document.querySelector('#stick').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: sx, y: sy, button: 'left', clickCount: 1 });
for (let i = 1; i <= 5; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sx, y: sy - i * 5, button: 'left', buttons: 1 }); await sleep(20); }
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: sx, y: sy - 25, button: 'left', clickCount: 1 });
for (let i = 0; i < 40 && !/计划模式/.test(await feedback()); i++) await sleep(100);
check('摇杆向上', /计划模式/.test(await feedback()), await feedback());
// 麦克风按住 0.8 秒
const [mx, my] = await js(`(() => { const r = document.querySelector('[data-cmd="mic"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: mx, y: my, button: 'left', clickCount: 1 });
await sleep(500);
await shot('08-mic-recording.png');
check('麦克风按住：录音中', /录音中/.test(await feedback()), await feedback());
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: mx, y: my, button: 'left', clickCount: 1 });
await sleep(1800);
check('麦克风松开：识别完成', /识别好了/.test(await feedback()), await feedback());

// ---------- agent 之间直接切换的中途帧 ----------
const freezeShots = async (from, to, frames) => {
  await js(`AgentKeys.freezeClock(null); AgentKeys.setAgentState(${from})`);
  await sleep(2600);
  await js(`window.__t0 = AgentKeys.now(); AgentKeys.freezeClock(__t0); AgentKeys.setAgentState(${to})`);
  for (const [dt, name] of frames) { await js(`AgentKeys.freezeClock(__t0 + ${dt})`); await sleep(1100); await shot(name); }
  await js(`AgentKeys.freezeClock(null)`);
};
await click('#simChats [data-chats="none"]');
if (await js(`AgentKeys.view.fast`)) await click('[data-cmd="fast"]');   // 前面测过快速模式，关掉再拍
await freezeShots(`{ agent: 'codex', status: 'working' }`, `{ agent: 'grokBot', status: 'working' }`,
  [[0.2, '09a-codex-to-grok-1.png'], [0.5, '09b-codex-to-grok-2.png']]);

// ---------- 悬停反馈 ----------
const [hx, hy] = await js(`(() => { const r = document.querySelector('[data-cmd="approve"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hx, y: hy });
await sleep(700);
check('悬停命中批准键（键帽抬起）', await js(`document.querySelector('[data-cmd="approve"]').matches(':hover')`));
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });

// ---------- 切换中途帧（空闲 → Codex、Codex → Gemini、Gemini → 空闲） ----------
await js(`AgentKeys.setAgentState({ agent: null, status: 'idle' })`);
if (await js(`AgentKeys.view.fast`)) await click('[data-cmd="fast"]');
await freezeShots(`{ agent: null, status: 'idle' }`, `{ agent: 'codex', status: 'working' }`,
  [[0.25, '10a-idle-to-codex-1.png'], [0.55, '10b-idle-to-codex-2.png']]);
await freezeShots(`{ agent: 'codex', status: 'working' }`, `{ agent: 'gemini', status: 'working' }`,
  [[0.2, '11a-codex-to-gemini-1.png'], [0.45, '11b-codex-to-gemini-2.png'], [0.75, '11c-codex-to-gemini-3.png']]);
await freezeShots(`{ agent: 'gemini', status: 'working' }`, `{ agent: null, status: 'idle' }`,
  [[0.3, '12a-gemini-to-idle-1.png'], [0.7, '12b-gemini-to-idle-2.png']]);

check('页面没有脚本错误', errors.length === 0, errors.join(' | '));
writeFileSync(join(root, 'docs', 'check-result.txt'), results.map(r => `${r.ok ? '通过' : '失败'}  ${r.name}  ${r.detail}`).join('\n') + '\n');
ws.close(); chrome.kill();
process.exit(results.every(r => r.ok) ? 0 : 1);
