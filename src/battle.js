/* =====================================================
   战斗系统：Pixi 舞台 · 骨骼动画全自动演出
   自动回合 → 血条动画 → 受击抖动 → 终结秒杀特效（瞬·穿云指）
===================================================== */
import { Container, Graphics, Text } from 'pixi.js';
import { tween } from './tween.js';
import { buildCharacter } from './bones.js';
import { CHARACTERS } from './data.js';
import { battleLogMsg, clearBattleLog, showBattleLogWrap } from './ui.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

const LIN_THOUGHTS = [
  '炼气三层？在北非这片地方，也算得上号人物了。可惜——遇到了我。',
  '太慢了。这就是佣兵界的巅峰么？真没意思。',
  '陪他玩玩，正好活动活动筋骨。',
  '这匕首耍得不错……不过，也就是不错而已。'
];

/* ---- 日志（DOM 浮层） ---- */
async function logThought(who, text) { battleLogMsg('bt-thought', '💭 ' + who, '#8a6fc0', '：' + text); await sleep(520); }
async function logDlg(who, color, text) { battleLogMsg('bt-dlg', who, color, '：' + text); await sleep(660); }
async function logAction(text) { battleLogMsg('bt-action', null, null, '⚡ ' + text); await sleep(620); }
async function logSys(text) { battleLogMsg('bt-sys', null, null, text); await sleep(520); }

/* ---- 血条 ---- */
function makeBar(x, y, w) {
  const c = new Container();
  const bg = new Graphics();
  bg.roundRect(0, 0, w, 14, 7); bg.fill(0x1a1410);
  c.addChild(bg);
  const fill = new Graphics();
  c.addChild(fill);
  c.position.set(x, y);
  return { c, fill, w };
}
function setBar(bar, ratio, color) {
  bar.fill.clear();
  bar.fill.roundRect(0, 0, bar.w, 14, 7);
  bar.fill.fill({ color: 0x000000, alpha: 0.35 });
  if (ratio > 0) {
    bar.fill.roundRect(0, 0, Math.max(0, bar.w * Math.max(0, ratio)), 14, 7);
    bar.fill.fill(color[0]);
  }
}

/* ---- 受击抖动 ---- */
function shakeBone(bone, amp) {
  const x0 = bone.root.x;
  tween(bone.root, { x: x0 - amp }, 50, { ease: 'easeOut', onDone: () =>
    tween(bone.root, { x: x0 + amp * 0.7 }, 50, { onDone: () =>
      tween(bone.root, { x: x0 - amp * 0.4 }, 50, { onDone: () =>
        tween(bone.root, { x: x0 }, 80) }) }) });
}

/* ---- 伤害飘字 ---- */
function floatDmg(fxLayer, x, y, num, crit) {
  const t = new Text({
    text: '-' + num,
    style: { fontSize: crit ? 32 : 24, fontWeight: '900', fill: crit ? 0xf0c75e : 0xffffff }
  });
  t.anchor.set(0.5);
  t.x = x; t.y = y;
  fxLayer.addChild(t);
  tween(t, { y: y - 66, alpha: 0 }, 950, { ease: 'easeOut', onDone: () => t.removeFromParent() });
}

/* ---- 攻击动作 ---- */
async function doAttack(attacker, defender, delay) {
  attacker.attackPose();
  await sleep(230);
  shakeBone(defender, 11);
  await sleep(delay);
  attacker.resetPose();
}

/* ---- 终结演出：冲击波 + 金字 ---- */
async function finisherFx(fxLayer, x, y) {
  for (let i = 0; i < 3; i++) {
    const ring = new Graphics();
    ring.circle(0, 0, 26); ring.stroke({ width: 7 - i * 2, color: 0xf0c75e });
    ring.x = x; ring.y = y; ring.alpha = 0;
    fxLayer.addChild(ring);
    tween(ring.scale, { x: 5.4, y: 5.4 }, 480, { ease: 'easeOut', onDone: () => ring.removeFromParent() });
    tween(ring, { alpha: 0.95 }, 90, { onDone: () => tween(ring, { alpha: 0 }, 380) });
    await sleep(160);
  }
  const big = new Text({
    text: '瞬 · 穿云指',
    style: { fontSize: 46, fontWeight: '900', fill: 0xf0c75e, fontFamily: 'KaiTi, 楷体, serif', letterSpacing: 8 }
  });
  big.anchor.set(0.5); big.x = x; big.y = y - 130;
  fxLayer.addChild(big);
  tween(big.scale, { x: 1.25, y: 1.25 }, 520, { ease: 'easeOutBack' });
  await sleep(950);
  tween(big, { alpha: 0 }, 400, { onDone: () => big.removeFromParent() });
  await sleep(400);
}

/* ---- 玉佩微光（失败保护） ---- */
async function jadeFx(fxLayer, x, y) {
  for (let i = 0; i < 2; i++) {
    const halo = new Graphics();
    halo.circle(0, 0, 20); halo.fill({ color: 0x7ee0a3, alpha: 0.5 });
    halo.x = x; halo.y = y;
    fxLayer.addChild(halo);
    tween(halo.scale, { x: 4, y: 4 }, 700, { ease: 'easeOut', onDone: () => halo.removeFromParent() });
    tween(halo, { alpha: 0 }, 700);
    await sleep(360);
  }
}

/* ---- 主战斗（全自动演出） ---- */
export async function runBattle(ctx) {
  const { app, world, stageLayer, fxLayer } = ctx;
  const W = () => app.screen.width, H = () => app.screen.height;

  stageLayer.visible = false;                 // 隐藏对话立绘
  showBattleLogWrap(true);
  clearBattleLog();
  const prevBg = ctx.currentBg;
  ctx.setBg('africa');

  const P = CHARACTERS.linYi.battleData;
  const E = CHARACTERS.heimamba.battleData;

  /* 骨骼立绘 */
  const lin = buildCharacter('linYi', CHARACTERS.linYi);
  const hei = buildCharacter('heimamba', CHARACTERS.heimamba);
  const linX = W() * 0.26, heiX = W() * 0.74, gy = H() - 42;
  lin.root.position.set(linX, gy + 40); lin.root.alpha = 0;
  hei.root.position.set(heiX, gy + 40); hei.root.alpha = 0;
  lin.root.scale.set(0.92); hei.root.scale.set(0.92);
  world.addChild(lin.root, hei.root);
  tween(lin.root, { y: gy, alpha: 1 }, 550, { ease: 'easeOutBack' });
  tween(hei.root, { y: gy, alpha: 1 }, 550, { ease: 'easeOutBack' });
  await sleep(600);

  /* 名字 + 血条 */
  const nameTexts = [];
  const mkName = (txt, color, x) => {
    const t = new Text({ text: txt, style: { fontSize: 16, fontWeight: '700', fill: color } });
    t.anchor.set(0.5, 0);
    t.position.set(x, gy - 132);
    world.addChild(t);
    nameTexts.push(t);
    return t;
  };
  mkName('林逸', 0x5aa7ff, linX);
  mkName('黑曼巴', 0xff6b6b, heiX);
  const barW = Math.min(190, W() * 0.22);
  const barL = makeBar(linX - barW / 2, gy - 116, barW);
  const barR = makeBar(heiX - barW / 2, gy - 116, barW);
  world.addChild(barL.c, barR.c);

  let pHp = P.hp, eHp = E.hp;
  const drawBars = () => {
    setBar(barL, pHp / P.hp, [0x2ecc71, 0x7ee0a3]);
    setBar(barR, eHp / E.hp, [0xe74c3c, 0xff6b6b]);
  };
  drawBars();
  const hpTextL = new Text({ text: '', style: { fontSize: 11, fill: 0xffffff } });
  hpTextL.anchor.set(0.5, 0); hpTextL.position.set(linX, gy - 100); world.addChild(hpTextL);
  const hpTextR = new Text({ text: '', style: { fontSize: 11, fill: 0xffffff } });
  hpTextR.anchor.set(0.5, 0); hpTextR.position.set(heiX, gy - 100); world.addChild(hpTextR);
  const updHpText = () => { hpTextL.text = `${Math.max(0, Math.ceil(pHp))}/${P.hp}`; hpTextR.text = `${Math.max(0, Math.ceil(eHp))}/${E.hp}`; };
  updHpText();

  /* ---- 演出 ---- */
  await logSys('—— 北非回忆 · 遭遇战 ——');
  await logAction('黑曼巴拔出匕首，率先扑来——');

  let finished = false;
  while (eHp > 0 && pHp > 0) {
    /* 林逸回合（自动） */
    $battleMsg('—— 林逸 出手 ——');
    await logThought('林逸', LIN_THOUGHTS[randInt(0, LIN_THOUGHTS.length - 1)]);
    await logAction('林逸脚尖一点，人已欺至黑曼巴身前，一掌拍出——！');
    const pDmg = randInt(P.atk[0], P.atk[1]);
    await doAttack(lin, hei, 260);
    eHp -= pDmg;
    floatDmg(fxLayer, heiX, gy - 160, pDmg, pDmg >= 16);
    drawBars(); updHpText();
    await logSys(`黑曼巴 受到 ${pDmg} 点伤害`);
    await sleep(320);

    if (eHp <= E.hp * 0.2) {
      /* 终结触发：瞬·穿云指 */
      $battleMsg('—— 终结 ——');
      await logDlg('黑曼巴', '#ff6b6b', '不可能……我黑曼巴纵横北非十年……怎么、怎么会……');
      await logThought('林逸', '游戏时间，结束了。');
      await logAction('林逸的眼神倏然变冷，身上的气息轰然暴涨——炼气九层，不再掩饰！');
      await logSys('—— 黑曼巴 心胆俱裂 ——');
      await finisherFx(fxLayer, heiX, gy - 150);
      eHp = 0;
      floatDmg(fxLayer, heiX, gy - 160, 999, true);
      hei.setState('fall', { onDone: null });
      shakeBone(hei, 8);
      drawBars(); updHpText();
      await sleep(650);
      await logSys('黑曼巴 被击败！');
      await logDlg('林逸', '#5aa7ff', '守卫解决了。');
      finished = true;
      break;
    }

    /* 黑曼巴回合（自动） */
    $battleMsg('—— 黑曼巴 反扑 ——');
    await logDlg('黑曼巴', '#ff6b6b', eHp > E.hp * 0.5 ? '妈的……这小子邪门！' : '不可能……这速度……你、你是人是鬼？！');
    await logAction('黑曼巴暴喝一声，匕首带着寒光刺向林逸——！');
    const eDmg = randInt(E.atk[0], E.atk[1]);
    await doAttack(hei, lin, 260);
    pHp -= eDmg;
    floatDmg(fxLayer, linX, gy - 160, eDmg, false);
    drawBars(); updHpText();
    await logSys(`林逸 受到 ${eDmg} 点伤害`);
    await sleep(320);

    if (pHp <= 0) {
      /* 失败保护：玉佩微亮，剧情反杀 */
      await logSys('林逸 被击倒……');
      await jadeFx(fxLayer, linX, gy - 90);
      await logSys('【玉佩微亮】贴身玉佩传来一股温热的暖流，伤势尽复——');
      await logThought('林逸', '嘶……居然被这种货色逼到这一步。也好，热身结束了。');
      pHp = Math.round(P.hp * 0.5);
      eHp = Math.max(1, Math.round(eHp * 0.25));
      drawBars(); updHpText();
      await logSys('林逸 眼中寒芒一闪——游戏，正式结束。');
      await finisherFx(fxLayer, heiX, gy - 150);
      eHp = 0;
      floatDmg(fxLayer, heiX, gy - 160, 999, true);
      hei.setState('fall');
      drawBars(); updHpText();
      await sleep(650);
      await logSys('黑曼巴 被击败！');
      finished = true;
      break;
    }
  }
  $battleMsg('');

  /* 清理舞台 */
  await sleep(500);
  [lin.root, hei.root, barL.c, barR.c, hpTextL, hpTextR, ...nameTexts].forEach(o => o.removeFromParent());
  fxLayer.removeChildren();
  stageLayer.visible = true;
  showBattleLogWrap(false);
  ctx.setBg(prevBg);
  await sleep(300);
}

/* 战斗状态提示（顶部小字） */
function $battleMsg(text) {
  const el = document.getElementById('battleMsg');
  if (el) el.textContent = text;
}
