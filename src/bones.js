/* =====================================================
   代码骨骼立绘系统（PixiJS 容器层级 + 关节旋转动画）
   骨骼结构：root → hip → { legL/legR, torso → { armL/armR, neck → head } }
   动画状态：idle / speak / dim / highlight / fall / attack
===================================================== */
import { Container, Graphics, Text } from 'pixi.js';
import { tween } from './tween.js';

/* ---- 工具：圆角矩形 ---- */
function rr(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
  g.lineTo(x + w, y + h - r);
  g.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  g.lineTo(x + r, y + h);
  g.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  g.lineTo(x, y + r);
  g.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  g.closePath();
}

function hexToNum(hex) {
  return parseInt(hex.replace('#', ''), 16);
}

/* ---- 构建一个骨骼角色 ---- */
export function buildCharacter(id, cfg) {
  const C = hexToNum(cfg.skin), H = hexToNum(cfg.hair),
        S = hexToNum(cfg.shirt), P = hexToNum(cfg.pants);

  const root = new Container();          // 定位容器（世界坐标由舞台管理）
  const hip = new Container();           // 髋骨
  root.addChild(hip);
  hip.y = 0;

  /* ---- 双腿（绕髋关节旋转） ---- */
  const legL = new Container(); hip.addChild(legL); legL.x = -21; legL.y = -4;
  const legR = new Container(); hip.addChild(legR); legR.x = 21;  legR.y = -4;
  [legL, legR].forEach((leg, i) => {
    const g = new Graphics();
    rr(g, -19, 0, 38, 88, 12); g.fill(P);
    rr(g, -14, 6, 28, 70, 10); g.fill({ color: 0x000000, alpha: 0.08 });
    const shoe = new Graphics();
    rr(shoe, -17, 78, 34, 16, 8); shoe.fill(0x2b2b2b);
    leg.addChild(g, shoe);
  });

  /* ---- 躯干（绕髋旋转） ---- */
  const torso = new Container(); hip.addChild(torso); torso.y = -64;
  const chest = new Graphics();
  rr(chest, -62, -58, 124, 122, 26); chest.fill(S);
  rr(chest, -48, -46, 96, 96, 20); chest.fill({ color: 0x000000, alpha: 0.10 });
  torso.addChild(chest);
  /* 领口 */
  const collar = new Graphics();
  collar.moveTo(-14, -56); collar.lineTo(14, -56); collar.lineTo(6, -34); collar.lineTo(-6, -34);
  collar.closePath(); collar.fill(C);
  torso.addChild(collar);
  /* 腰带 */
  const belt = new Graphics();
  rr(belt, -62, 46, 124, 14, 6); belt.fill(0x3a3a3a);
  torso.addChild(belt);

  /* ---- 手臂（绕肩旋转） ---- */
  const armL = new Container(); torso.addChild(armL); armL.x = -54; armL.y = -52;
  const armR = new Container(); torso.addChild(armR); armR.x = 54;  armR.y = -52;
  [armL, armR].forEach((arm, i) => {
    const g = new Graphics();
    rr(g, -13, -8, 26, 92, 12); g.fill(S);
    rr(g, -10, -4, 20, 80, 10); g.fill({ color: 0x000000, alpha: 0.10 });
    const hand = new Graphics();
    rr(hand, -11, 76, 22, 18, 9); hand.fill(C);
    arm.addChild(g, hand);
    arm.rotation = i === 0 ? 0.12 : -0.12;   // 默认自然下垂微张
  });

  /* ---- 头（绕颈旋转） ---- */
  const neck = new Container(); torso.addChild(neck); neck.y = -58;
  const head = new Container(); neck.addChild(head);
  /* 后发 */
  const hairBack = new Graphics();
  hairBack.circle(0, 2, 41); hairBack.fill(H);
  hairBack.rect(-40, 6, 80, 34); hairBack.fill(H);
  head.addChild(hairBack);
  /* 脸 */
  const face = new Graphics();
  face.circle(0, 0, 38); face.fill(C);
  face.ellipse(0, 14, 26, 18); face.fill({ color: 0x000000, alpha: 0.05 });
  head.addChild(face);
  /* 头发（前刘海） */
  const hairFront = new Graphics();
  hairFront.circle(0, -6, 40); hairFront.fill(H);
  hairFront.rect(-40, -6, 80, 16); hairFront.fill(H);
  head.addChild(hairFront);
  /* 眼睛 */
  const eyeL = new Graphics(); eyeL.circle(-14, 2, 3.6); eyeL.fill(0x1a1a1a); head.addChild(eyeL);
  const eyeR = new Graphics(); eyeR.circle(14, 2, 3.6); eyeR.fill(0x1a1a1a); head.addChild(eyeR);
  /* 嘴（说话动画） */
  const mouth = new Graphics();
  mouth.ellipse(0, 16, 7, 3); mouth.fill(0xa05a4a);
  head.addChild(mouth);
  /* 眼镜 */
  if (cfg.glasses) {
    const gl = new Graphics();
    gl.roundRect(-24, -4, 20, 16, 4); gl.stroke({ width: 3, color: 0x2a2a2a });
    gl.roundRect(4, -4, 20, 16, 4); gl.stroke({ width: 3, color: 0x2a2a2a });
    gl.rect(-3, 2, 6, 3); gl.fill(0x2a2a2a);
    head.addChild(gl);
  }
  /* 头巾 */
  if (cfg.bandana) {
    const bd = new Graphics();
    rr(bd, -42, -16, 84, 26, 8); bd.fill(0x5a4a3a);
    bd.poly([30, 2, 44, 14, 42, 30, 34, 18]); bd.fill(0x4a3c2e);
    head.addChild(bd);
  }

  /* ---- 名字标签 ---- */
  const nameTag = new Text({
    text: cfg.name,
    style: { fontSize: 15, fontWeight: '700', fill: cfg.color, letterSpacing: 1 }
  });
  nameTag.anchor.set(0.5, 0);
  nameTag.y = 96;
  root.addChild(nameTag);
  const rankTag = new Text({
    text: cfg.level,
    style: { fontSize: 10.5, fill: '#98a2b5' }
  });
  rankTag.anchor.set(0.5, 0);
  rankTag.y = 116;
  root.addChild(rankTag);

  /* ---- 阴影 ---- */
  const shadow = new Graphics();
  shadow.ellipse(0, 108, 58, 10); shadow.fill({ color: 0x000000, alpha: 0.35 });
  shadow.zIndex = -1;
  root.addChild(shadow);

  /* ---- 动画状态 ---- */
  let state = 'idle';
  let stateTime = 0;
  const blinkTimer = { next: 2.5, open: 1 };
  let speakAmp = 1;
  let walkPhase = 0;

  const parts = { root, hip, torso, armL, armR, legL, legR, head, mouth, eyeL, eyeR, neck, nameTag, rankTag };

  function setState(s, opts = {}) {
    if (s === state) return;
    state = s;
    stateTime = 0;
    if (s === 'dim') tween(root, { alpha: 0.42 }, 350);
    else if (s === 'highlight') tween(root, { alpha: 1 }, 350);
    else if (s === 'idle') {
      tween(root, { alpha: 1 }, 300);
      tween(hip, { rotation: 0 }, 400);
    } else if (s === 'speak') {
      tween(root, { alpha: 1 }, 300);
    } else if (s === 'walk') {
      tween(root, { alpha: 1 }, 300);
    } else if (s === 'fall') {
      // 倒地：旋转 + 下沉 + 淡出
      tween(hip, { rotation: opts.dir || -1.25, x: 0, y: 40 }, 650, { ease: 'easeOutBack' });
      tween(torso, { rotation: 0.15 }, 650);
      tween(head, { rotation: -0.5 }, 650);
      tween(root, { alpha: 0.75 }, 650);
      if (opts.onDone) setTimeout(opts.onDone, 680);
    } else if (s === 'revive') {
      tween(hip, { rotation: 0, y: 0 }, 600, { ease: 'easeOutBack' });
      tween(torso, { rotation: 0 }, 600);
      tween(head, { rotation: 0 }, 600);
      tween(root, { alpha: 1 }, 400);
    }
  }

  /* ---- 攻击姿势（战斗用） ---- */
  function attackPose() {
    tween(armR, { rotation: -1.55 }, 160, { ease: 'easeOut' });  // 前臂击出
    tween(torso, { rotation: -0.14 }, 160);
    tween(head, { rotation: -0.08 }, 160);
  }
  function resetPose() {
    tween(armR, { rotation: -0.12 }, 260, { ease: 'easeOutBack' });
    tween(torso, { rotation: 0 }, 260);
    tween(head, { rotation: 0 }, 260);
  }
  function armWave() {
    tween(armL, { rotation: -0.7 }, 300, { ease: 'easeOut' });
    tween(armR, { rotation: 0.6 }, 300, { ease: 'easeOut' });
    setTimeout(() => {
      tween(armL, { rotation: 0.12 }, 400, { ease: 'easeOutBack' });
      tween(armR, { rotation: -0.12 }, 400, { ease: 'easeOutBack' });
    }, 700);
  }

  /* ---- 每帧更新（main ticker 调用） ---- */
  function update(dtSec) {
    stateTime += dtSec;
    const t = stateTime;
    if (state === 'idle') {
      torso.rotation = Math.sin(t * 1.4) * 0.018;        // 呼吸
      head.rotation = Math.sin(t * 0.9) * 0.03;
      /* 眨眼 */
      blinkTimer.next -= dtSec;
      if (blinkTimer.next <= 0) { blinkTimer.next = 2.2 + Math.random() * 2; blinkTimer.open = 0.14; }
      if (blinkTimer.open > 0) {
        blinkTimer.open -= dtSec;
        const s = Math.max(0.08, blinkTimer.open / 0.14);
        eyeL.scale.y = s; eyeR.scale.y = s;
      } else { eyeL.scale.y = 1; eyeR.scale.y = 1; }
    } else if (state === 'speak') {
      torso.rotation = Math.sin(t * 1.2) * 0.015;
      head.rotation = Math.sin(t * 6.5) * 0.06;          // 说话点头
      mouth.scale.y = 0.5 + Math.abs(Math.sin(t * 9)) * speakAmp;
      armR.rotation = -0.12 + Math.sin(t * 3) * 0.08;
    } else if (state === 'dim') {
      torso.rotation = Math.sin(t * 1.4) * 0.012;
      head.rotation = Math.sin(t * 0.9) * 0.02;
    } else if (state === 'walk') {
      /* 行走：双腿交替摆动 + 身体起伏 */
      walkPhase += dtSec * 10;
      const s = Math.sin(walkPhase);
      legL.rotation = s * 0.55;
      legR.rotation = -s * 0.55;
      torso.rotation = s * 0.035 + 0.05;         // 微微前倾
      head.rotation = s * 0.05;
      armL.rotation = -s * 0.35 + 0.15;
      armR.rotation = s * 0.35 - 0.15;
      hip.y = Math.abs(Math.cos(walkPhase)) * -4; // 上下起伏
      mouth.scale.y = 1;
      eyeL.scale.y = 1; eyeR.scale.y = 1;
    } else if (state === 'fall') {
      head.rotation = -0.45 + Math.sin(t * 2) * 0.03;
    }
  }

  return { id, root, hip, torso, neck, head, armL, armR, legL, legR, mouth, parts, setState, attackPose, resetPose, armWave, update, getName: () => cfg.name, getColor: () => cfg.color };
}

/* ---- 舞台管理：左右两个槽位 ---- */
export class Stage {
  constructor(parent, container) {
    this.parent = parent;
    this.container = container;      // 立绘层 Container
    this.slots = [null, null];       // [左, 右] 当前骨骼对象
    this.positions = { left: 0, right: 0, groundY: 0 };
  }

  layout(w, h) {
    this.positions.left = w * 0.30;
    this.positions.right = w * 0.70;
    this.positions.groundY = h - 52;
    this.slots.forEach((b, i) => {
      if (b) {
        b.root.x = i === 0 ? this.positions.left : this.positions.right;
        b.root.y = this.positions.groundY;
      }
    });
  }

  show(id, cfg) {
    // 已在场则高亮
    let idx = this.slots.findIndex(b => b && b.id === id);
    if (idx === -1) {
      idx = this.slots[0] === null ? 0 : 1;
      if (this.slots[idx]) { this.container.removeChild(this.slots[idx].root); }
      const bone = buildCharacter(id, cfg);
      bone.root.x = idx === 0 ? this.positions.left : this.positions.right;
      bone.root.y = this.positions.groundY + 46;
      bone.root.alpha = 0;
      this.container.addChild(bone.root);
      this.slots[idx] = bone;
      tween(bone.root, { y: this.positions.groundY, alpha: 1 }, 550, { ease: 'easeOutBack' });
    }
    this.slots.forEach((b, i) => {
      if (b) b.setState(i === idx ? 'speak' : 'dim');
    });
    return this.slots[idx];
  }

  showBattle(id, cfg, x) {
    const bone = buildCharacter(id, cfg);
    bone.root.x = x; bone.root.y = this.positions.groundY;
    this.container.addChild(bone.root);
    return bone;
  }

  dimAll() {
    this.slots.forEach(b => { if (b) b.setState('idle'); });
  }

  /* 按角色 id 查找在场骨骼（气泡定位用） */
  getBone(id) {
    const b = this.slots.find(x => x && x.id === id);
    return b || null;
  }

  clear() {
    this.slots.forEach((b, i) => { if (b) { this.container.removeChild(b.root); this.slots[i] = null; } });
  }

  update(dtSec) {
    this.slots.forEach(b => { if (b) b.update(dtSec); });
  }
}
