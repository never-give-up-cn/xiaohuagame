/* =====================================================
   场景系统：山村小屋 / 火车车厢 / 北非营地（程序化绘制 + 动态光影）
===================================================== */
import { Graphics, Texture, Sprite } from 'pixi.js';

/* ---- 工具：Canvas 线性渐变纹理 ---- */
function gradientTexture(w, h, stops, deg = 180) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  const grd = deg === 180
    ? ctx.createLinearGradient(0, 0, 0, h)
    : ctx.createLinearGradient(0, 0, w, 0);
  stops.forEach(([p, c]) => grd.addColorStop(p, c));
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, w, h);
  return Texture.from(cv);
}

function rr(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.moveTo(x + r, y); g.lineTo(x + w - r, y);
  g.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
  g.lineTo(x + w, y + h - r); g.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  g.lineTo(x + r, y + h); g.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  g.lineTo(x, y + r); g.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  g.closePath();
}

const SCENE_FUNCS = {
  hut: drawHut,
  train: drawTrain,
  africa: drawAfrica
};

/* 绘制场景到 container；返回每帧更新函数（可为 null） */
export function drawScene(name, container, w, h) {
  container.removeChildren();
  const fn = SCENE_FUNCS[name];
  if (!fn) return null;
  return fn(container, w, h);
}

/* ================= 山村小屋 ================= */
function drawHut(container, w, h) {
  /* 墙壁渐变 */
  const wall = new Sprite(gradientTexture(w, h, [
    [0, '#7d5c38'], [0.45, '#6a4c2e'], [1, '#58402a']
  ]));
  wall.width = w; wall.height = h;
  container.addChild(wall);

  /* 木窗 + 透光 */
  const winX = w * 0.09, winY = h * 0.10, winW = w * 0.16, winH = h * 0.22;
  const win = new Graphics();
  rr(win, winX, winY, winW, winH, 6); win.fill(0x4a3520);
  rr(win, winX + 8, winY + 8, winW - 16, winH - 16, 4); win.fill(0xf5b06b);
  win.rect(winX + winW / 2 - 3, winY + 10, 6, winH - 20); win.fill(0x4a3520);
  win.rect(winX + 10, winY + winH / 2 - 3, winW - 20, 6); win.fill(0x4a3520);
  container.addChild(win);

  /* 窗光（动态闪烁） */
  const glow = new Graphics();
  glow.circle(winX + winW / 2, winY + winH / 2, winW * 1.1);
  glow.fill({ color: 0xffd98a, alpha: 0.10 });
  container.addChild(glow);

  /* 挂饰（红椒串） */
  const deco = new Graphics();
  rr(deco, w * 0.84, h * 0.12, 8, h * 0.20, 4); deco.fill(0x6b5030);
  for (let i = 0; i < 5; i++) {
    deco.circle(w * 0.84, h * 0.14 + i * h * 0.035, 5); deco.fill(0xc0392b);
  }
  deco.circle(w * 0.84, h * 0.145 + 4 * h * 0.035, 5); deco.fill(0xa93226);
  container.addChild(deco);

  /* 土炕 */
  const kang = new Graphics();
  kang.rect(0, h * 0.82, w, h * 0.18); kang.fill(0x8f6f47);
  kang.rect(0, h * 0.82, w, 5); kang.fill(0x6d5236);
  kang.rect(0, h * 0.82 + 5, w, h * 0.18 - 12); kang.fill(0x6d5236);
  kang.rect(w * 0.02, h * 0.85, w * 0.20, h * 0.10); kang.fill({ color: 0x000000, alpha: 0.15 });
  kang.rect(w * 0.78, h * 0.85, w * 0.20, h * 0.10); kang.fill({ color: 0x000000, alpha: 0.15 });
  container.addChild(kang);

  /* 茴香豆碟子（炕沿小桌） */
  const table = new Graphics();
  rr(table, w * 0.42, h * 0.80, w * 0.16, 6, 3); table.fill(0x5a4326);
  container.addChild(table);
  const bowl = new Graphics();
  bowl.ellipse(w * 0.50, h * 0.80 - 2, w * 0.035, 7); bowl.fill(0x4a3520);
  bowl.ellipse(w * 0.50, h * 0.80 - 3, w * 0.026, 5); bowl.fill(0xc9a86a);
  container.addChild(bowl);

  /* 动态：窗光呼吸 */
  let t = 0;
  return dtSec => {
    t += dtSec;
    glow.alpha = 0.10 + Math.sin(t * 0.8) * 0.04;
  };
}

/* ================= 火车车厢 ================= */
function drawTrain(container, w, h) {
  /* 车厢底色 */
  const wall = new Sprite(gradientTexture(w, h, [
    [0, '#2e3d4e'], [0.5, '#27333f'], [1, '#202a33']
  ]));
  wall.width = w; wall.height = h;
  container.addChild(wall);

  /* 大车窗（夜色 + 流动灯光） */
  const winH = h * 0.36, winY = h * 0.06;
  const winFrame = new Graphics();
  winFrame.rect(0, winY - 6, w, winH + 12); winFrame.fill(0x151c26);
  container.addChild(winFrame);

  const win = new Sprite(gradientTexture(w, h * 0.36, [
    [0, '#0d141d'], [1, '#18212c']
  ], 0));
  win.y = winY;
  container.addChild(win);

  /* 窗外流动夜景光点 */
  const lights = [];
  for (let i = 0; i < 26; i++) {
    const dot = new Graphics();
    dot.circle(0, 0, 1 + Math.random() * 1.6);
    dot.fill(Math.random() < 0.5 ? 0xffc878 : 0xfff5e0);
    dot.alpha = 0.35 + Math.random() * 0.6;
    dot.y = winY + Math.random() * winH;
    dot.x = Math.random() * w;
    container.addChild(dot);
    lights.push({ g: dot, speed: 60 + Math.random() * 130, y0: dot.y, amp: Math.random() * 14 });
  }

  /* 窗框分隔线 */
  const bar = new Graphics();
  bar.rect(w / 2 - 3, winY, 6, winH); bar.fill(0x4a5a68);
  container.addChild(bar);

  /* 座椅 */
  const seat = new Graphics();
  seat.rect(0, h * 0.74, w, h * 0.26); seat.fill(0x2b3640);
  seat.rect(0, h * 0.74, w, 6); seat.fill(0x57687a);
  [0.10, 0.78].forEach(xr => {
    seat.rect(w * xr, h * 0.74 - 6, w * 0.14, h * 0.28); seat.fill(0x4d5f6e);
    seat.rect(w * xr, h * 0.74 - 6, w * 0.14, 7); seat.fill(0x5d7383);
  });
  container.addChild(seat);

  /* 行李架 */
  const rack = new Graphics();
  rack.rect(0, h * 0.48, w, 7); rack.fill(0x4a5a68);
  for (let i = 0; i < 6; i++) {
    rack.rect(w * 0.08 + i * w * 0.16, h * 0.48 - 14, w * 0.09, 13); rack.fill(i % 2 ? 0x6b4a3a : 0x3a4a5a);
  }
  container.addChild(rack);

  /* 动态：光点流动 */
  let t = 0;
  return dtSec => {
    t += dtSec;
    lights.forEach(l => {
      l.g.x -= l.speed * dtSec;
      l.g.y = l.y0 + Math.sin(t * 2 + l.y0) * l.amp;
      if (l.g.x < -5) { l.g.x = w + 5; l.g.y = winY + Math.random() * winH; l.y0 = l.g.y; }
    });
  };
}

/* ================= 北非营地（夜） ================= */
function drawAfrica(container, w, h) {
  /* 夜空 */
  const sky = new Sprite(gradientTexture(w, h, [
    [0, '#070b14'], [0.6, '#0c1320'], [1, '#131d2b']
  ]));
  sky.width = w; sky.height = h;
  container.addChild(sky);

  /* 星星 */
  for (let i = 0; i < 46; i++) {
    const st = new Graphics();
    st.circle(Math.random() * w, Math.random() * h * 0.6, 0.7 + Math.random() * 1.1);
    st.fill(0xffffff);
    st.alpha = 0.25 + Math.random() * 0.6;
    container.addChild(st);
  }

  /* 月亮 + 光晕 */
  const moonX = w * 0.76, moonY = h * 0.10;
  const halo = new Graphics();
  halo.circle(moonX, moonY, 56); halo.fill({ color: 0xf0f0dc, alpha: 0.08 });
  halo.circle(moonX, moonY, 34); halo.fill({ color: 0xf0f0dc, alpha: 0.14 });
  container.addChild(halo);
  const moon = new Graphics();
  moon.circle(moonX, moonY, 17); moon.fill(0xf0f0dc);
  moon.circle(moonX - 6, moonY - 3, 3.4); moon.fill(0xc9c9b8);
  moon.circle(moonX + 5, moonY + 5, 2.6); moon.fill(0xc9c9b8);
  container.addChild(moon);

  /* 沙丘剪影 */
  const dune = new Graphics();
  dune.moveTo(0, h * 0.78);
  dune.bezierCurveTo(w * 0.18, h * 0.66, w * 0.34, h * 0.84, w * 0.52, h * 0.74);
  dune.bezierCurveTo(w * 0.66, h * 0.66, w * 0.84, h * 0.80, w, h * 0.70);
  dune.lineTo(w, h); dune.lineTo(0, h);
  dune.closePath();
  dune.fill(0x1a2330);
  container.addChild(dune);

  const dune2 = new Graphics();
  dune2.moveTo(0, h * 0.88);
  dune2.bezierCurveTo(w * 0.3, h * 0.76, w * 0.6, h * 0.94, w, h * 0.80);
  dune2.lineTo(w, h); dune2.lineTo(0, h);
  dune2.closePath();
  dune2.fill(0x0d1219);
  container.addChild(dune2);

  /* 帐篷 */
  const tentX = w * 0.80, tentY = h * 0.60;
  const tent = new Graphics();
  tent.moveTo(tentX, tentY + 46);
  tent.lineTo(tentX + 46, tentY - 44);
  tent.lineTo(tentX + 92, tentY + 46);
  tent.closePath();
  tent.fill(0x2c3747);
  tent.rect(tentX + 38, tentY - 8, 16, 20); tent.fill({ color: 0x0a0f16, alpha: 0.8 });
  container.addChild(tent);

  /* 篝火（动态） */
  const fireX = w * 0.16, fireY = h * 0.76;
  const glow = new Graphics();
  glow.circle(fireX, fireY, 34); glow.fill({ color: 0xff963c, alpha: 0.16 });
  container.addChild(glow);
  const wood = new Graphics();
  wood.poly([fireX - 14, fireY + 8, fireX + 14, fireY + 8, fireX + 8, fireY, fireX - 8, fireY]);
  wood.fill(0x3a2a1a);
  container.addChild(wood);
  const flame = new Graphics();
  container.addChild(flame);

  /* 动态：火焰跳动 */
  let t = 0;
  return dtSec => {
    t += dtSec;
    flame.clear();
    const s = 1 + Math.sin(t * 7) * 0.22 + Math.sin(t * 13.3) * 0.12;
    flame.ellipse(fireX, fireY - 8 * s, 6.5 * s, 15 * s); flame.fill(0xffb347);
    flame.ellipse(fireX, fireY - 4, 4.2 * s, 9 * s); flame.fill(0xff7b2d);
    glow.alpha = 0.13 + Math.sin(t * 5) * 0.05;
  };
}
