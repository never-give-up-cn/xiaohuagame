/* =====================================================
   战斗系统：像素场景内全自动战斗（不切换场景）
   - 黑曼巴直接出现在当前俯视场景中（车厢过道）
   - 像素小人冲撞攻击 / 抖动受击 / 伤害飘字 / 倒地
   - 血条与战斗日志为 DOM 浮层
===================================================== */
import { Graphics, Text } from 'pixi.js';
import { tween } from './tween.js';
import { CHARACTERS } from './data.js';
import { battleLogMsg, clearBattleLog, showBattleLogWrap, $ } from './ui.js';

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

/* ---- 血条（DOM） ---- */
function setHpFill(which, ratio) {
  const el = $(which);
  if (el) el.style.width = Math.max(0, Math.min(100, ratio * 100)) + '%';
}

/* ---- 伤害飘字（Pixi fxLayer） ---- */
function floatDmg(fxLayer, x, y, num, crit) {
  const t = new Text({
    text: '-' + num,
    style: { fontSize: crit ? 30 : 22, fontWeight: '900', fill: crit ? 0xf0c75e : 0xffffff }
  });
  t.anchor.set(0.5);
  t.x = x; t.y = y;
  fxLayer.addChild(t);
  tween(t, { y: y - 58, alpha: 0 }, 950, { ease: 'easeOut', onDone: () => t.removeFromParent() });
}

/* ---- 终结特效：冲击波 + 金字 ---- */
async function finisherFx(fxLayer, x, y) {
  for (let i = 0; i < 3; i++) {
    const ring = new Graphics();
    ring.circle(0, 0, 22); ring.stroke({ width: 6 - i * 2, color: 0xf0c75e });
    ring.x = x; ring.y = y; ring.alpha = 0;
    fxLayer.addChild(ring);
    tween(ring.scale, { x: 4.6, y: 4.6 }, 480, { ease: 'easeOut', onDone: () => ring.removeFromParent() });
    tween(ring, { alpha: 0.95 }, 90, { onDone: () => tween(ring, { alpha: 0 }, 380) });
    await sleep(160);
  }
  const big = new Text({
    text: '瞬 · 穿云指',
    style: { fontSize: 42, fontWeight: '900', fill: 0xf0c75e, fontFamily: 'KaiTi, 楷体, serif', letterSpacing: 8 }
  });
  big.anchor.set(0.5); big.x = x; big.y = y - 70;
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
    halo.circle(0, 0, 16); halo.fill({ color: 0x7ee0a3, alpha: 0.5 });
    halo.x = x; halo.y = y;
    fxLayer.addChild(halo);
    tween(halo.scale, { x: 4, y: 4 }, 700, { ease: 'easeOut', onDone: () => halo.removeFromParent() });
    tween(halo, { alpha: 0 }, 700);
    await sleep(360);
  }
}

/* ---- 冲撞攻击动画 ---- */
async function strike(pixelWorld, attackerId, defenderId, atkX, atkY, defPos) {
  const aPos = pixelWorld.charScreenPos(attackerId);
  if (!aPos || !defPos) return;
  /* 冲向目标 */
  await pixelWorld.moveCharTo(attackerId, defPos.x - (attackerId === 'linYi' ? -18 : 18), defPos.y, 230);
  /* 命中抖动 */
  pixelWorld.shakeChar(defenderId, 10);
  await sleep(150);
  /* 返回原位 */
  await pixelWorld.moveCharTo(attackerId, atkX, atkY, 260);
}

/* =====================================================
   主战斗（像素场景内，全自动）
===================================================== */
export async function runBattle(ctx) {
  const { app, pixelWorld, fxLayer } = ctx;
  const P = CHARACTERS.linYi.battleData;
  const E = CHARACTERS.heimamba.battleData;

  showBattleLogWrap(true);
  clearBattleLog();

  /* 黑曼巴登场：出现在当前场景（火车上/车厢中），战斗期间火车暂停 */
  pixelWorld.pauseTrain(true);
  const tp = pixelWorld.getTrainPos();
  pixelWorld.addNpcScreen('heimamba', tp ? tp.x + 36 : app.screen.width * 0.7, (tp ? tp.y : app.screen.height * 0.7), 'left');
  await sleep(500);

  /* 双方初始位置（屏幕坐标） */
  const linPos = pixelWorld.charScreenPos('linYi');
  const manPos = pixelWorld.charScreenPos('heimamba');
  if (!linPos || !manPos) {
    showBattleLogWrap(false);
    return;
  }

  /* 血条 */
  setHpFill('hpFillP', 1);
  setHpFill('hpFillE', 1);
  let pHp = P.hp, eHp = E.hp;

  await logSys('—— 北非回忆 · 遭遇战 ——');
  await logAction('黑曼巴拔出匕首，率先扑来——');

  let finished = false;
  while (eHp > 0 && pHp > 0) {
    /* 林逸回合（自动） */
    battleMsg('—— 林逸 出手 ——');
    await logThought('林逸', LIN_THOUGHTS[randInt(0, LIN_THOUGHTS.length - 1)]);
    await logAction('林逸脚尖一点，人已欺至黑曼巴身前，一掌拍出——！');
    const pDmg = randInt(P.atk[0], P.atk[1]);
    await strike(pixelWorld, 'linYi', 'heimamba', linPos.x, linPos.y, manPos);
    eHp -= pDmg;
    floatDmg(fxLayer, manPos.x, manPos.y - 40, pDmg, pDmg >= 16);
    setHpFill('hpFillE', eHp / E.hp);
    await logSys(`黑曼巴 受到 ${pDmg} 点伤害`);
    await sleep(300);

    if (eHp <= E.hp * 0.2) {
      /* 终结触发：瞬·穿云指 */
      battleMsg('—— 终结 ——');
      await logDlg('黑曼巴', '#ff6b6b', '不可能……我黑曼巴纵横北非十年……怎么、怎么会……');
      await logThought('林逸', '游戏时间，结束了。');
      await logAction('林逸的眼神倏然变冷，气息轰然暴涨——炼气九层，不再掩饰！');
      await logSys('—— 黑曼巴 心胆俱裂 ——');
      await finisherFx(fxLayer, manPos.x, manPos.y - 40);
      eHp = 0;
      floatDmg(fxLayer, manPos.x, manPos.y - 40, 999, true);
      pixelWorld.fallChar('heimamba');
      setHpFill('hpFillE', 0);
      await sleep(700);
      await logSys('黑曼巴 被击败！');
      await logDlg('林逸', '#5aa7ff', '守卫解决了。');
      finished = true;
      break;
    }

    /* 黑曼巴回合（自动） */
    battleMsg('—— 黑曼巴 反扑 ——');
    await logDlg('黑曼巴', '#ff6b6b', eHp > E.hp * 0.5 ? '妈的……这小子邪门！' : '不可能……这速度……你、你是人是鬼？！');
    await logAction('黑曼巴暴喝一声，匕首带着寒光刺向林逸——！');
    const eDmg = randInt(E.atk[0], E.atk[1]);
    await strike(pixelWorld, 'heimamba', 'linYi', manPos.x, manPos.y, linPos);
    pHp -= eDmg;
    floatDmg(fxLayer, linPos.x, linPos.y - 40, eDmg, false);
    setHpFill('hpFillP', pHp / P.hp);
    await logSys(`林逸 受到 ${eDmg} 点伤害`);
    await sleep(300);

    if (pHp <= 0) {
      /* 失败保护：玉佩微亮，剧情反杀 */
      await logSys('林逸 被击倒……');
      pixelWorld.fallChar('linYi');
      await jadeFx(fxLayer, linPos.x, linPos.y - 40);
      await logSys('【玉佩微亮】贴身玉佩传来一股温热的暖流，伤势尽复——');
      await logThought('林逸', '嘶……居然被这种货色逼到这一步。也好，热身结束了。');
      pixelWorld.reviveChar('linYi');
      pHp = Math.round(P.hp * 0.5);
      eHp = Math.max(1, Math.round(eHp * 0.25));
      setHpFill('hpFillP', pHp / P.hp);
      setHpFill('hpFillE', eHp / E.hp);
      await logSys('林逸 眼中寒芒一闪——游戏，正式结束。');
      await finisherFx(fxLayer, manPos.x, manPos.y - 40);
      eHp = 0;
      floatDmg(fxLayer, manPos.x, manPos.y - 40, 999, true);
      pixelWorld.fallChar('heimamba');
      setHpFill('hpFillE', 0);
      await sleep(700);
      await logSys('黑曼巴 被击败！');
      finished = true;
      break;
    }
  }
  battleMsg('');

  /* 黑曼巴退场，火车恢复行驶 */
  await sleep(600);
  pixelWorld.removeNpc('heimamba');
  pixelWorld.pauseTrain(false);
  showBattleLogWrap(false);
  await sleep(300);
}

function battleMsg(text) {
  const el = $('battleMsg');
  if (el) el.textContent = text;
}
