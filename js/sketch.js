// 简笔画图标与切换动画。画法参考 a private companion keyboard app：
// 外轮廓是 192 条半径组成的一笔描边，切换时半径按弹簧曲线从一个形状流到另一个；
// 切换时旧图标“收笔”擦掉、新图标“描线”长出来，外轮廓半径同时按弹簧从旧形状流到新形状；落地后有一圈细线光环和每个图标自己的小动作。
// 坐标与原作一致：28×22 pt 画布、y 轴向上，绘制时整体放大。

const Sketch = (() => {
  const N = 192, STROKE = 1.3, DURATION = 0.90, TAIL = 0.21;
  const geminiQuadrant = [
    0.9962, 0.9862, 0.9154, 0.8469, 0.7954, 0.7554, 0.7231, 0.6931, 0.6700, 0.6492, 0.6315, 0.6154, 0.6023,
    0.5892, 0.5792, 0.5708, 0.5631, 0.5562, 0.5508, 0.5446, 0.5408, 0.5377, 0.5362, 0.5354, 0.5346,
  ];
  const table = f => Array.from({ length: N }, (_, i) => f(i / N * 2 * Math.PI));
  const roundedRect = (a, b, c) => t => {
    let lo = 0, hi = Math.hypot(a, b);
    for (let k = 0; k < 32; k++) {
      const mid = (lo + hi) / 2, qx = Math.abs(mid * Math.cos(t)) - (a - c), qy = Math.abs(mid * Math.sin(t)) - (b - c);
      if (Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - c <= 0) lo = mid; else hi = mid;
    }
    return lo;
  };
  const RADII = {
    // 默认态：Codex Micro 的简约图标——方形圆角机身（原 MG75 是横向的笔记本键盘）
    keyboard: table(roundedRect(8.7, 8.7, 2.9)),
    gemini: Array.from({ length: N }, (_, i) => geminiQuadrant[Math.min(i % 48, 48 - i % 48)] * 7.1),
    // Grok Bot：用户给的头像——白色圆润的团子脸，比正圆略宽，底部稍微压平
    grokBot: table(t => { const sn = Math.sin(t); return 7.7 * (1 + 0.06 * Math.cos(2 * t)) * (1 - 0.07 * Math.pow(Math.max(0, -sn), 3)) * (1 + 0.015 * Math.max(0, sn)); }),
    codex: table(t => 7.6 * (1 + 0.06 * Math.cos(8 * t))),
  };
  const DETAIL_SCALE = { keyboard: 1, codex: 7.6 / 6.3, grokBot: 1, gemini: 1 };
  const pose = icon => ({ radii: RADII[icon], details: icon === 'gemini' ? {} : { [icon]: 1 }, fill: icon === 'gemini' || icon === 'grokBot' ? 1 : 0 });

  const clamp = v => Math.min(Math.max(v, 0), 1);
  function spring(t, z = 0.7, w = 10) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const wd = w * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + z * w / wd * Math.sin(wd * t));
  }
  const smooth = t => { const u = clamp(t); return u * u * (3 - 2 * u); };
  const bump = (g, a, b) => Math.sin(Math.PI * clamp((g - a) / (b - a)));
  const sin2 = u => Math.pow(Math.sin(Math.PI * clamp(u)), 2);

  function blend(from, to, t) {
    const e = spring(t), appear = spring((t - 0.30) / 0.70, 0.72, 11), vanish = 1 - smooth(t / 0.36);
    const radii = from.radii.map((r, i) => r + (to.radii[i] - r) * e);
    const details = {};
    for (const icon of Object.keys(RADII)) {
      const a = from.details[icon] ?? 0, b = to.details[icon] ?? 0;
      const w = b >= a ? a + (b - a) * appear : a * vanish;
      if (w > 0.001) details[icon] = w;
    }
    return { radii, details, fill: from.fill + (to.fill - from.fill) * clamp(e) };
  }

  function sparkle(ctx, radius) {
    ctx.beginPath();
    for (let i = 0; i < 48; i++) {
      const t = i / 48 * 2 * Math.PI, r = geminiQuadrant[Math.min(i % 12, 12 - i % 12) * 4] * radius;
      i ? ctx.lineTo(r * Math.cos(t), r * Math.sin(t)) : ctx.moveTo(r * Math.cos(t), r * Math.sin(t));
    }
    ctx.closePath();
  }
  function roundRectPath(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

  function drawDetail(ctx, icon, w, line, g) {
    if (icon === 'keyboard') {
      // Codex Micro 4×4 排布：旋钮（圆圈）、agent 键（空心方块）、摇杆（实心圆点）、命令键（实心方块）、触摸键（小圆点）+ 2U 麦克风键 + Codex 键
      const P = 3.75, X = c => (c - 1.5) * P, Y = r => (1.5 - r) * P, k = 2.55;
      const sq = (c, r, solid, wide = 1) => {
        const w = k + (wide - 1) * P;
        roundRectPath(ctx, X(c) + (wide - 1) * P / 2 - w / 2, Y(r) - k / 2, w, k, 0.7);
        if (solid) ctx.fill(); else { ctx.lineWidth = 0.62 * line; ctx.stroke(); }
      };
      ctx.lineWidth = 0.62 * line;
      ctx.beginPath(); ctx.arc(X(0), Y(0), 1.25, 0, 2 * Math.PI); ctx.stroke();
      sq(1, 0, false); sq(2, 0, false);
      ctx.beginPath(); ctx.arc(X(3), Y(0), 1.05, 0, 2 * Math.PI); ctx.fill();
      for (let c = 0; c < 4; c++) sq(c, 1, false);
      for (let c = 0; c < 4; c++) sq(c, 2, true);
      ctx.beginPath(); ctx.arc(X(0), Y(3), 0.9, 0, 2 * Math.PI); ctx.fill();
      sq(1, 3, true, 2); sq(3, 3, true);
    } else if (icon === 'codex') {
      ctx.lineWidth = 1.55 * line / DETAIL_SCALE.codex;
      ctx.beginPath(); ctx.moveTo(-3.1, 2.0); ctx.lineTo(-0.9, 0); ctx.lineTo(-3.1, -2.0); ctx.stroke();
      if (g != null) ctx.globalAlpha = Math.min(w, 1) * (1 - Math.min(1, 1.6 * bump(g, 0.1, 0.55)));   // 光标眨一下
      ctx.beginPath(); ctx.moveTo(0.7, -2.1); ctx.lineTo(3.3, -2.1); ctx.stroke();
    } else if (icon === 'grokBot') {
      // 两只黑色竖椭圆小眼睛，略微往左上斜；眨眼时压扁。脸是白色时眼睛用深色画，脸是深色时（默认态的墨线）把眼睛挖空
      const lightFace = ctx.__lightFace !== false;
      ctx.globalCompositeOperation = lightFace ? 'source-over' : 'destination-out';
      if (lightFace) ctx.fillStyle = '#1d1f24';
      const blink = Math.max(g != null ? bump(g, 0.1, 0.55) : 0, ctx.__blink || 0);
      const look = ctx.__look || 0;
      for (const [x, tilt] of [[-2.35, 0.16], [2.35, 0.16]]) {
        ctx.save();
        ctx.translate(x + look * 0.6, 0.85);
        ctx.rotate(tilt);
        ctx.scale(w, w * (1 - 0.88 * blink));
        ctx.beginPath(); ctx.ellipse(0, 0, 1.12, 2.05, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  // 画一帧。halo：完成提示的光环进度（0…1）；glow：落地小动作 { icon, g }
  // trace：外轮廓描到哪（0…1，1 = 整圈）；retract：为 true 时线条从起笔处往回收（擦除），否则从起笔处往前长
  function draw(ctx, p, { color, bodyScale = 1, bodyRotation = 0, halo = null, glow = null, alpha = 1, trace = 1, retract = false, blink = 0, look = 0 }) {
    ctx.save();
    const m = /(\d+)\D+(\d+)\D+(\d+)/.exec(color);
    ctx.__lightFace = !m || (+m[1] + +m[2] + +m[3]) > 380; ctx.__blink = blink; ctx.__look = look;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineCap = ctx.lineJoin = 'round';
    const pulse = halo != null ? Math.sin(Math.PI * Math.min(halo / 0.5, 1)) : 0;
    ctx.save();
    const swell = glow?.icon === 'gemini' ? 1 + 0.05 * bump(glow.g, 0, 1) : 1;
    ctx.rotate(bodyRotation);
    ctx.scale(bodyScale * swell, bodyScale * swell);
    const ls = 1 / (bodyScale * swell);
    const baseStroke = STROKE + 0.35 * (p.details.codex ?? 0);
    ctx.lineWidth = (baseStroke * (1 - 0.75 * p.fill) + 0.35 * pulse) * ls;
    const outline = new Path2D();
    p.radii.forEach((r, i) => { const t = i / N * 2 * Math.PI; i ? outline.lineTo(r * Math.cos(t), r * Math.sin(t)) : outline.moveTo(r * Math.cos(t), r * Math.sin(t)); });
    outline.closePath();
    // 画到一个独立图层里，Grok 的眼睛才能只挖空图标本身
    if (p.fill > 0.001) { ctx.globalAlpha = alpha * Math.min(p.fill, 1); ctx.fill(outline); ctx.globalAlpha = alpha; }
    if (trace < 0.999) {
      // 一笔描边：起笔在左上（135°），沿逆时针生长；擦除时从起笔那头往回收
      const i0 = N * 3 / 8, pts = [];
      for (let k = 0; k <= N; k++) { const i = (i0 + k) % N, a = i / N * 2 * Math.PI; pts.push([p.radii[i] * Math.cos(a), p.radii[i] * Math.sin(a)]); }
      const seg = []; let len = 0;
      for (let k = 0; k < N; k++) { const d = Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]); seg.push(d); len += d; }
      const lo = retract ? (1 - Math.max(0, trace)) * len : 0, hi = retract ? len : Math.max(0, trace) * len;
      if (hi - lo > 0.01) {
        const at = d => { let acc = 0; for (let k = 0; k < N; k++) { if (acc + seg[k] >= d) { const u = (d - acc) / seg[k]; return [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u, k]; } acc += seg[k]; } return [...pts[N], N]; };
        const a = at(lo), b = at(hi);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]);
        for (let k = a[2] + 1; k <= b[2]; k++) ctx.lineTo(pts[k][0], pts[k][1]);
        ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
    } else ctx.stroke(outline);
    if (glow?.icon === 'keyboard') {
      // 一道柔光从左到右扫过键盘
      const x = -12 + 24 * smooth(glow.g);
      ctx.save(); ctx.clip(outline);
      const band = ctx.createLinearGradient(x - 4.5, 0, x + 4.5, 0);
      band.addColorStop(0, 'transparent'); band.addColorStop(0.5, color); band.addColorStop(1, 'transparent');
      ctx.globalAlpha = alpha * 0.32; ctx.fillStyle = band; ctx.fillRect(-12, -12, 24, 24);
      ctx.restore();
    }
    for (const [icon, w] of Object.entries(p.details)) {
      ctx.save();
      ctx.globalAlpha = alpha * Math.min(w, 1);
      const k = DETAIL_SCALE[icon];
      ctx.scale(k, k);
      // 细节线条按权重描出来 / 收回去（虚线长度 = 权重 × 笔画长度），不再整体缩放
      if (w < 0.999) { ctx.setLineDash([Math.max(0, w) * 9, 9]); ctx.lineDashOffset = 0; ctx.globalAlpha = alpha * Math.min(1, w * 1.6); }
      if (icon === 'keyboard' && w < 0.999) ctx.scale(0.6 + 0.4 * w, 0.6 + 0.4 * w);
      drawDetail(ctx, icon, w * alpha, ls, glow?.icon === icon ? glow.g : null);
      ctx.setLineDash([]);
      ctx.restore();
    }
    ctx.restore();
    if (glow && glow.icon !== 'keyboard') {
      const g = glow.g, u = 1 - (1 - g) * (1 - g), rx = 10.4 + 2.8 * u, ry = 9.6 + 0.8 * u;
      ctx.globalAlpha = alpha * 0.48 * (1 - g) * (1 - g) * smooth(g / 0.12); ctx.lineWidth = 1.0 - 0.4 * g;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, 2 * Math.PI); ctx.stroke();
      if (glow.icon === 'gemini') {
        ctx.globalAlpha = alpha;
        ctx.translate(6.6, 5.4);
        sparkle(ctx, 2.1 * bump(g, 0.05, 0.75)); ctx.fill();
      }
    }
    if (halo != null && halo < 1) {
      const u = 1 - Math.pow(1 - halo, 3), rx = 10.4 + 2.8 * u, ry = 9.6 + 0.8 * u;
      ctx.globalAlpha = alpha * 0.5 * (1 - u) * (1 - u) * smooth(halo / 0.15); ctx.lineWidth = 1.05 - 0.45 * u;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, 2 * Math.PI); ctx.stroke();
    }
    ctx.restore();
  }

  // 一次切换中某一时刻的画面（DURATION 秒，再加 TAIL 秒的落地小动作）：
  // 0～0.40 s  旧图标收笔：细节先擦掉，外轮廓从起笔处往回收，实心部分褪掉，整体压扁一点（MG75 的 bodyScale 曲线）
  // 0.30～0.80 s 新图标描线：外轮廓从旧形状按弹簧流向新形状的同时一笔描出来
  // 0.55～0.90 s 新细节一笔笔长出来，实心部分随后填上；落地后光环 + 每个图标自己的小动作
  function frame(ctx, from, to, icon, completion, elapsed, opts) {
    const D = DURATION;
    const t = Math.min(elapsed / D, 1);
    const out = clamp(elapsed / 0.40), inn = clamp((elapsed - 0.30) / 0.50);
    const squash = 1 - 0.18 * sin2(clamp(elapsed / 0.40) * 0.5) ;
    let p = blend(to, to, 1);
    if (elapsed < 0.40 && from) {
      const old = { radii: from.radii, details: {}, fill: from.fill * (1 - smooth(out / 0.6)) };
      for (const [k, w] of Object.entries(from.details)) old.details[k] = w * (1 - smooth(out / 0.55));
      draw(ctx, old, { ...opts, bodyScale: squash, bodyRotation: -0.10 * sin2(out * 0.5), trace: 1 - smooth((out - 0.15) / 0.85), retract: true,
        alpha: (opts.alpha ?? 1) * (1 - smooth((out - 0.85) / 0.15)) });
    }
    if (elapsed >= 0.30) {
      const e = spring(inn, 0.7, 10);
      const radii = (from || to).radii.map((r, i) => r + (to.radii[i] - r) * e);
      const details = {};
      for (const [k, w] of Object.entries(to.details)) { const g = smooth((elapsed - 0.55) / 0.35) * w; if (g > 0.001) details[k] = g; }
      p = { radii, details, fill: to.fill * smooth((elapsed - 0.62) / 0.28) };
      const scale = 0.82 + 0.18 * spring(inn, 0.62, 11);
      draw(ctx, p, { ...opts, bodyScale: scale, bodyRotation: 0.10 * (1 - spring(inn)), trace: smooth(inn / 0.8),
        halo: completion ? t / 0.88 : null, glow: elapsed > D ? { icon, g: (elapsed - D) / TAIL } : null });
    }
    return p;
  }

  return { pose, draw, frame, DURATION, TAIL, TOTAL: DURATION + TAIL };
})();
