/* =====================================================
   主游戏：纯 canvas 2D（参考正交载具 demo）
   状态机：站台送行 → 上火车 → 行驶（骗子戏+战斗）→ 到站
          → 下车 → 转乘小汽车 → 高速 → 鹏展大厦 → 第一章完
===================================================== */
import { TILE, drawTrainSprite, drawCarSprite } from './pixel.js';
import { T, getTile, unlockRegion, Entity, Vehicle, Camera } from './world.js';
import { CHARACTERS } from './data.js';
import * as UI from './ui.js';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const VIEW_W = 1200, VIEW_H = 600;
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---- 状态 ---- */
const S = {
  PLATFORM_TALK: 0, BOARD_TRAIN: 1, TRAIN_RUN: 2, ARRIVE_STOP: 3,
  PEOPLE_OFF: 4, TALK_GROUND: 5, GET_IN_CAR: 6, CAR_HIGHWAY: 7,
  ARRIVE_TOWER: 8, TOWER_TALK: 9, END: 10
};
let state = S.PLATFORM_TALK;
let stateTimer = 0;
let autoPlay = false;
let gameRunning = false;
let inBattle = false;

/* ---- 世界 ---- */
unlockRegion('station_area');
const train = new Vehicle('train', drawTrainSprite());
const car = new Vehicle('car', drawCarSprite());
const camera = new Camera(VIEW_W, VIEW_H);
const entities = new Map();

function addEntity(id, tx, ty, dir) {
  const e = new Entity(id, CHARACTERS[id], tx * TILE + TILE / 2, ty * TILE + TILE, dir);
  if (dir) e.dir = dir;
  entities.set(id, e);
  return e;
}

/* ---- 气泡系统（canvas 绘制 + 打字机） ---- */
let bubble = null;          // {who, text, x, y, typed, timer}
function hideBubble() { bubble = null; }
function typeInto(who, text, done) {
  bubble = { who, text, typed: 0, done, timer: 0 };
}
function updateBubble(dtSec) {
  if (!bubble) return;
  bubble.timer += dtSec;
  const speed = 24;   // 字/秒
  const target = Math.floor(bubble.timer * speed);
  if (target > bubble.text.length) {
    /* 打完：等待后继续 */
    if (bubble.timer > bubble.text.length / speed + 0.7) {
      const d = bubble.done;
      bubble = null;
      if (d) d();
    }
  }
}
function drawBubble(ctx2) {
  if (!bubble) return;
  const c = CHARACTERS[bubble.who];
  const e = entities.get(bubble.who);
  if (!e) return;
  const p = e.getPos();
  const sx = p.x - camera.x, sy = p.y - camera.y;
  const BW = Math.min(400, VIEW_W * 0.5);
  const nameH = 22;
  const shown = bubble.text.slice(0, Math.floor(bubble.timer * 24));
  const charsPerLine = Math.floor((BW - 28) / 15);
  const lines = Math.max(1, Math.ceil(shown.length / charsPerLine));
  const estH = nameH + 10 + lines * 22 + 12;

  const bx = Math.max(BW / 2 + 8, Math.min(VIEW_W - BW / 2 - 8, sx));
  const by = Math.max(20, sy - 52 - estH);

  ctx2.save();
  /* 框 */
  ctx2.fillStyle = 'rgba(20,26,44,0.95)';
  ctx2.strokeStyle = '#d4af37';
  ctx2.lineWidth = 2;
  roundRect(ctx2, bx - BW / 2, by, BW, estH, 12);
  ctx2.fill();
  ctx2.stroke();
  /* 尾巴 */
  const tailX = bx;
  ctx2.beginPath();
  ctx2.moveTo(tailX - 8, by + estH);
  ctx2.lineTo(tailX, by + estH + 12);
  ctx2.lineTo(tailX + 8, by + estH);
  ctx2.closePath();
  ctx2.fill();
  /* 名字 */
  ctx2.fillStyle = c.color;
  ctx2.font = 'bold 13px "Microsoft YaHei", sans-serif';
  ctx2.textAlign = 'left';
  ctx2.fillText(c.name + ' · ' + c.role, bx - BW / 2 + 14, by + 18);
  /* 文本 */
  ctx2.fillStyle = '#e9e6df';
  ctx2.font = '15px "Microsoft YaHei", sans-serif';
  /* 简单换行 */
  let yy = by + nameH + 14;
  for (let i = 0; i < lines; i++) {
    const seg = shown.slice(i * charsPerLine, (i + 1) * charsPerLine);
    ctx2.fillText(seg, bx - BW / 2 + 14, yy);
    yy += 22;
  }
  ctx2.restore();
}
function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
  c.lineTo(x + w, y + h - r);
  c.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  c.lineTo(x + r, y + h);
  c.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  c.lineTo(x, y + r);
  c.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  c.closePath();
}

/* =====================================================
   对话驱动
===================================================== */
let dialogue = [];          // [{who, text}]
let dlgIdx = 0;
let dlgActive = false;

function playDialogue(list, onDone) {
  dialogue = list;
  dlgIdx = 0;
  dlgActive = true;
  dlgOnDone = onDone;
  nextLine();
}
let dlgOnDone = null;
function nextLine() {
  if (dlgIdx >= dialogue.length) {
    dlgActive = false;
    if (dlgOnDone) { const d = dlgOnDone; dlgOnDone = null; d(); }
    return;
  }
  const line = dialogue[dlgIdx];
  dlgIdx++;
  UI.addChip(line.who);
  UI.pushHistory(line.who ? 'dlg' : 'narr', line.who, line.text);
  typeInto(line.who, line.text, () => {
    if (autoPlay) {
      setTimeout(() => {
        if (dlgActive) nextLine();
      }, 400);
    } else {
      UI.setNextBtn('继 续 ▸', true);
      nextBtnArmed = true;
    }
  });
}
let nextBtnArmed = false;

/* ---- 剧情对话文本（取自小说） ---- */
const TALK_PLATFORM = [
  { who: 'linOld', text: '这就是你去北非的酬劳！' },
  { who: 'linYi', text: '老头子，你不会是耍我吧？二百块？我很怀疑你是不是在克扣我的酬劳！' },
  { who: 'linOld', text: '有钱拿就不错了！好了，这些年你也历练得差不多了，那一件大事，也差不多是时候了。' },
  { who: 'linOld', text: '你去松山市，鹏展集团，找一个叫楚鹏展的人，他会告诉你接下来要做什么。' },
  { who: 'linOld', text: '这个任务你做好了——一辈子，就不愁吃喝了！' },
  { who: 'linYi', text: '真的假的？！' },
  { who: 'linOld', text: '我什么时候骗过你？不去我换人了！' },
  { who: 'linYi', text: '去，我当然去！' },
  { who: 'linOld', text: '小逸啊，一路上小心……到了给老子来个电话。' },
  { who: 'linYi', text: '（心理）老头子这回倒是大方……可我怎么总觉得哪里不对劲呢？' }
];
const TALK_TRAIN = [
  { who: 'mazi', text: '“啪”，男人拉开一罐可乐，将拉环随手扔在了桌上。' },
  { who: 'pingtou', text: '哇！哇！哇塞！一等奖！！' },
  { who: 'mazi', text: '给我，这是我的……' },
  { who: 'pingtou', text: '什么你的？哪儿写你名字了？你名叫一等奖啊？' },
  { who: 'yanjing', text: '依我看，不如这样——你们两个平分了这奖，这样谁也不吃亏！' },
  { who: 'yanjing', text: '这上面写了，一等奖是十万元，扣掉个税剩八万。你们谁去领奖，就给另一个人三万块钱，自己拿五万。' },
  { who: 'mazi', text: '行！你给我三万吧，然后你去领奖！' },
  { who: 'pingtou', text: '这……我也没带那么多钱啊！' },
  { who: 'yanjing', text: '（转向林逸）小兄弟，这可是千载难逢的发财好机会啊！你有没有钱，先给他们一人三万，你拿着拉环去领奖，一下子就能赚两万！' },
  { who: 'linYi', text: '（心理）麻子脸是甲方，小平头是乙方，眼镜男是托——三个人，一伙的。这小破戏演得倒挺卖力。' }
];
const TALK_GROUND = [
  { who: 'linYi', text: '（心理）按国际惯例，这单暗杀任务少说也有几十万酬劳吧？可到手只有那两张皱皱巴巴的百元大钞……老头子，你可真是我亲爹！' }
];
const TALK_HIGHWAY = [
  { who: 'driver', text: '小伙子，你去哪里啊？' },
  { who: 'linYi', text: '（递纸条）去这个地址。' },
  { who: 'driver', text: '（看纸条，脸绿了）松山市光明大道36号，鹏展大厦，距离11.2公里，走新二环桥……这还黑谁去呀？' },
  { who: 'driver', text: '坐好了，走新二环桥，一会儿就到！' }
];
const TALK_TOWER = [
  { who: 'baoanA', text: '先生，您要找谁？' },
  { who: 'linYi', text: '等下啊，我看看……我找楚鹏展。' },
  { who: 'baoanB', text: '（拉小保安）董事长啊！别乱说话，被队长听到了小心被炒鱿鱼！' },
  { who: 'baoanB', text: '你找楚董事长干什么？' },
  { who: 'linYi', text: '不是我找他，是我家老头子叫我找他。' },
  { who: 'baoanB', text: '董事长没在，你走吧……' },
  { who: 'linYi', text: '（心理）不就是看我穿得土气么？狗眼看人低！' },
  { who: 'linYi', text: '既然没在，那我就进去等他！' }
];

/* =====================================================
   流程控制
===================================================== */
function setState(s) {
  state = s;
  stateTimer = 0;
}

/* 站台送行对话开始 */
function startGame() {
  UI.hideTitle();
  UI.hideEndScreen();
  unlockRegion('station_area');
  entities.clear();
  train.passengers = [];
  car.passengers = [];
  addEntity('linYi', 15, 6, 'left');
  addEntity('linOld', 11, 6, 'right');
  camera.follow(entities.get('linYi'));
  camera.x = 0; camera.y = 0;
  state = S.PLATFORM_TALK;
  stateTimer = 0;
  gameRunning = true;
  playDialogue(TALK_PLATFORM, () => {
    UI.setNextBtn('', false);
    boardTrain();
  });
}

/* 林逸走上火车 */
async function boardTrain() {
  setState(S.BOARD_TRAIN);
  UI.setNextBtn('', false);
  const lin = entities.get('linYi');
  await lin.moveTo(9, 6, 140);       // 走到上车点
  /* 火车出现 */
  train.x = 8 * TILE;
  train.y = 6 * TILE;
  train.speed = 0;
  train.arrived = false;
  train.paused = true;
  camera.follow(train);
  /* 上车（绑定乘客） */
  lin.unbind();
  lin.bind(train, -20, -10);
  ['mazi', 'pingtou', 'yanjing'].forEach((id, i) => {
    const e = addEntity(id, 9, 6, 'right');
    e.bind(train, [-7, 7, 20][i], -10);
  });
  /* 火车启动 */
  train.path = [{ x: 8 * TILE, y: 6 * TILE }, { x: 22 * TILE, y: 6 * TILE }];
  train.pointIdx = 1;
  train.speed = 46;
  train.paused = false;
  setState(S.TRAIN_RUN);
  UI.updateBanner('列车启动，驶向松山市……');
  setTimeout(() => {
    UI.setNextBtn('', false);
    playDialogue(TALK_TRAIN, () => {
      battleSequence();
    });
  }, 1500);
}

/* 回忆战斗：黑曼巴出现在火车旁 */
async function battleSequence() {
  inBattle = true;
  UI.showBattleLogWrap(true);
  UI.clearBattleLog();
  train.paused = true;
  const mamba = addEntity('heimamba', 18, 5, 'left');
  const lin = entities.get('linYi');
  camera.follow(train);
  await battleLog('—— 北非回忆 · 遭遇战 ——');
  await battleLog('⚡ 黑曼巴拔出匕首，率先扑来——！');
  const P = CHARACTERS.linYi.battleData;
  const E = CHARACTERS.heimamba.battleData;
  let pHp = P.hp, eHp = E.hp;
  setHp('hpFillP', 1); setHp('hpFillE', 1);

  while (eHp > 0 && pHp > 0) {
    /* 林逸回合 */
    await battleLog('💭 林逸：太慢了。这就是佣兵界的巅峰么？真没意思。');
    await battleLog('⚡ 林逸脚尖一点，人已欺至黑曼巴身前，一掌拍出——！');
    const pDmg = 12 + Math.floor(Math.random() * 7);
    await strikeAnim(lin, mamba);
    eHp -= pDmg;
    setHp('hpFillE', eHp / E.hp);
    floatDmg(mamba.getPos(), pDmg);
    await battleLog(`黑曼巴 受到 ${pDmg} 点伤害`);
    await sleep(400);
    if (eHp <= E.hp * 0.2) {
      await battleLog('💭 林逸：游戏时间，结束了。');
      await battleLog('⚡ 林逸眼神倏然变冷，气息轰然暴涨——炼气九层，不再掩饰！');
      finisherFx(mamba.getPos());
      eHp = 0;
      setHp('hpFillE', 0);
      floatDmg(mamba.getPos(), 999);
      mamba.rot = 1.2; mamba.alpha = 0.5;
      await sleep(800);
      await battleLog('黑曼巴 被击败！');
      await battleLog('林逸：守卫解决了。');
      break;
    }
    /* 黑曼巴回合 */
    await battleLog('⚡ 黑曼巴暴喝一声，匕首带着寒光刺向林逸——！');
    const eDmg = 9 + Math.floor(Math.random() * 5);
    await strikeAnim(mamba, lin);
    pHp -= eDmg;
    setHp('hpFillP', pHp / P.hp);
    floatDmg(lin.getPos(), eDmg);
    await battleLog(`林逸 受到 ${eDmg} 点伤害`);
    await sleep(400);
    if (pHp <= 0) {
      await battleLog('林逸 被击倒……');
      await battleLog('【玉佩微亮】贴身玉佩传来一股温热的暖流，伤势尽复——');
      pHp = Math.round(P.hp * 0.5);
      setHp('hpFillP', pHp / P.hp);
    }
  }
  UI.showBattleLogWrap(false);
  entities.delete('heimamba');
  train.paused = false;
  inBattle = false;
  /* 继续行驶（火车已到站，由主循环检测触发下车） */
  camera.follow(train);
}

/* 战斗辅助 */
function setHp(id, r) {
  const el = document.getElementById(id);
  if (el) el.style.width = Math.max(0, Math.min(100, r * 100)) + '%';
}
async function battleLog(text) {
  const log = document.getElementById('battleLog');
  const m = document.createElement('div');
  m.className = 'bt-msg';
  m.textContent = text;
  log.appendChild(m);
  log.scrollTop = log.scrollHeight;
  await sleep(text.startsWith('💭') ? 520 : (text.startsWith('⚡') ? 620 : 420));
}
async function strikeAnim(atk, def) {
  const a0 = { x: atk.x, y: atk.y };
  const d = def.getPos();
  const t0 = performance.now();
  const dur = 260;
  while (performance.now() - t0 < dur) {
    const t = Math.min(1, (performance.now() - t0) / dur);
    atk.x = a0.x + (d.x - a0.x) * t;
    atk.y = a0.y + (d.y - a0.y) * t;
    await sleep(16);
  }
  /* 受击抖动 */
  const dx0 = def.x;
  for (let i = 0; i < 4; i++) {
    def.x = dx0 + (i % 2 === 0 ? 9 : -9);
    await sleep(50);
  }
  def.x = dx0;
  /* 返回 */
  const t1 = performance.now();
  while (performance.now() - t1 < dur) {
    const t = Math.min(1, (performance.now() - t1) / dur);
    atk.x = d.x + (a0.x - d.x) * t;
    atk.y = d.y + (a0.y - d.y) * t;
    await sleep(16);
  }
  atk.x = a0.x; atk.y = a0.y;
}
let dmgFloats = [];
function floatDmg(pos, num) {
  dmgFloats.push({ x: pos.x, y: pos.y - 30, num, t: 0 });
}
function finisherFx(pos) {
  dmgFloats.push({ x: pos.x, y: pos.y - 60, num: '瞬·穿云指！', t: 0, big: true });
  for (let i = 0; i < 6; i++) {
    dmgFloats.push({ x: pos.x + (Math.random() - 0.5) * 80, y: pos.y - 30 + (Math.random() - 0.5) * 60, num: '✦', t: 0, spark: true });
  }
}
function updateFx(dtSec) {
  dmgFloats.forEach(f => { f.t += dtSec; f.y -= 40 * dtSec; });
  dmgFloats = dmgFloats.filter(f => f.t < 1);
}

/* 到站下车 */
async function arriveAtStation() {
  setState(S.ARRIVE_STOP);
  await sleep(1200);
  UI.updateBanner('列车缓缓停靠在松山站……');
  /* 下车 */
  const lin = entities.get('linYi');
  lin.unbind();
  lin.x = (21) * TILE + TILE / 2;
  lin.y = 6 * TILE + TILE;
  lin.dir = 'down';
  ['mazi', 'pingtou', 'yanjing'].forEach(id => {
    const e = entities.get(id);
    if (e) { e.unbind(); entities.delete(id); }
  });
  camera.follow(lin);
  setState(S.PEOPLE_OFF);
  await sleep(900);
  UI.updateBanner('');
  playDialogue(TALK_GROUND, async () => {
    UI.setNextBtn('', false);
    await getInCar();
  });
}

/* 转乘小汽车 */
async function getInCar() {
  setState(S.GET_IN_CAR);
  const lin = entities.get('linYi');
  await lin.moveTo(5, 8, 150);       // 走到小汽车旁
  /* 小汽车启动 */
  car.x = 5 * TILE;
  car.y = 8 * TILE;
  car.speed = 0;
  car.arrived = false;
  unlockRegion('tower');
  camera.follow(car);
  lin.unbind();
  lin.bind(car, -12, 0);
  const drv = addEntity('driver', 5, 8, 'up');
  drv.bind(car, 12, 0);
  /* 上高速 */
  car.path = [
    { x: 5 * TILE, y: 8 * TILE },
    { x: 8 * TILE, y: 9 * TILE },
    { x: 38 * TILE, y: 9 * TILE }
  ];
  car.pointIdx = 1;
  car.speed = 110;
  setState(S.CAR_HIGHWAY);
  UI.updateBanner('出租车驶向高速入口……');
  setTimeout(() => {
    playDialogue(TALK_HIGHWAY, async () => {
      UI.setNextBtn('', false);
      await arriveAtTower();
    });
  }, 1500);
}

/* 到达鹏展大厦 */
async function arriveAtTower() {
  const lin = entities.get('linYi');
  lin.unbind();
  const drv = entities.get('driver');
  if (drv) { drv.unbind(); entities.delete('driver'); }
  lin.x = (36) * TILE + TILE / 2;
  lin.y = 10 * TILE + TILE;
  lin.dir = 'up';
  camera.follow(lin);
  addEntity('baoanA', 34, 10, 'down');
  addEntity('baoanB', 39, 10, 'down');
  setState(S.ARRIVE_TOWER);
  await sleep(900);
  UI.updateBanner('');
  playDialogue(TALK_TOWER, () => {
    UI.setNextBtn('', false);
    finishChapter();
  });
}

/* 第一章完 */
function finishChapter() {
  setState(S.END);
  localStorage.setItem('xhs_ch1_done', '1');
  UI.showEndScreen();
}

/* =====================================================
   瓦片渲染（视口裁剪）
===================================================== */
function drawTile(t, x, y) {
  switch (t) {
    case T.GRASS:
      ctx.fillStyle = '#547d47'; ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = '#628f53';
      for (let i = 0; i < 6; i++) ctx.fillRect(x + Math.random() * 36, y + Math.random() * 36, 2, 2);
      break;
    case T.ROAD:
      ctx.fillStyle = '#8c806e'; ctx.fillRect(x, y, TILE, TILE);
      break;
    case T.WALL:
      ctx.fillStyle = '#805c4b'; ctx.fillRect(x, y, TILE, TILE);
      ctx.strokeStyle = '#5a4033'; ctx.strokeRect(x + 0.5, y + 0.5, TILE, TILE);
      break;
    case T.FLOOR:
      ctx.fillStyle = '#b8a992'; ctx.fillRect(x, y, TILE, TILE);
      ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.strokeRect(x + 0.5, y + 0.5, TILE, TILE);
      break;
    case T.RAIL:
      ctx.fillStyle = '#444'; ctx.fillRect(x, y, TILE, TILE);
      ctx.strokeStyle = '#222'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, y + 20); ctx.lineTo(x + TILE, y + 20); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y + 28); ctx.lineTo(x + TILE, y + 28); ctx.stroke();
      break;
    case T.STATION:
      ctx.fillStyle = '#797968'; ctx.fillRect(x, y, TILE, TILE);
      ctx.strokeStyle = '#555'; ctx.strokeRect(x + 0.5, y + 0.5, TILE, TILE);
      break;
    case T.HIGHWAY:
      ctx.fillStyle = '#3a3a3a'; ctx.fillRect(x, y, TILE, TILE);
      ctx.strokeStyle = '#f4d03f'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y + 20); ctx.lineTo(x + TILE, y + 20); ctx.stroke();
      break;
    case T.CARPARK:
      ctx.fillStyle = '#6e7578'; ctx.fillRect(x, y, TILE, TILE);
      ctx.strokeStyle = '#555'; ctx.strokeRect(x + 0.5, y + 0.5, TILE, TILE);
      break;
    case T.TREE:
      ctx.fillStyle = '#547d47'; ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = '#2f5a2f';
      ctx.beginPath(); ctx.arc(x + 20, y + 18, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5a3f2a';
      ctx.fillRect(x + 17, y + 26, 6, TILE - 26);
      break;
    case T.WATER:
      ctx.fillStyle = '#4a7aa8'; ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = '#5c8cc0'; ctx.fillRect(x + 8, y + 12, 12, 3);
      ctx.fillRect(x + 22, y + 22, 8, 3);
      break;
    case T.FENCE:
      ctx.fillStyle = '#547d47'; ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = '#7a6a52';
      ctx.fillRect(x + 14, y, 8, TILE);
      ctx.fillRect(x, y + 8, TILE, 5);
      break;
    case T.LAMP:
      ctx.fillStyle = '#547d47'; ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = '#39445a'; ctx.fillRect(x + 17, y + 12, 6, TILE - 12);
      ctx.fillStyle = '#ffe9b8'; ctx.fillRect(x + 10, y, 20, 12);
      break;
    case T.HOUSE:
      ctx.fillStyle = '#8a6a4a'; ctx.fillRect(x, y, TILE, TILE);
      ctx.strokeStyle = '#5a4033'; ctx.strokeRect(x + 0.5, y + 0.5, TILE, TILE);
      ctx.fillStyle = '#8a4a3a'; ctx.fillRect(x - 4, y - 10, TILE + 8, 10);
      break;
    case T.TOWER:
      ctx.fillStyle = '#2c3e5c'; ctx.fillRect(x, y, TILE, TILE);
      ctx.strokeStyle = '#1f2d4a'; ctx.strokeRect(x + 0.5, y + 0.5, TILE, TILE);
      ctx.fillStyle = 'rgba(255,210,122,.5)';
      ctx.fillRect(x + 6, y + 8, TILE - 12, 6);
      ctx.fillRect(x + 6, y + 22, TILE - 12, 6);
      break;
    case T.PLATFORM:
      ctx.fillStyle = '#8a8a92'; ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = '#70707a'; ctx.fillRect(x, y, TILE, 4);
      break;
    case T.BUSH:
      ctx.fillStyle = '#4e7a3a'; ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = '#2f5a2f'; ctx.fillRect(x + 5, y + 5, TILE - 10, TILE - 10);
      break;
    default:
      ctx.fillStyle = '#547d47'; ctx.fillRect(x, y, TILE, TILE);
  }
}

function render() {
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  /* 视口内瓦片 */
  const tx0 = Math.floor(camera.x / TILE) - 1;
  const ty0 = Math.floor(camera.y / TILE) - 1;
  const tx1 = tx0 + Math.ceil(VIEW_W / TILE) + 2;
  const ty1 = ty0 + Math.ceil(VIEW_H / TILE) + 2;
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      drawTile(getTile(tx, ty), tx * TILE - camera.x, ty * TILE - camera.y);
    }
  }
  /* 载具 */
  train.draw(ctx, camera);
  car.draw(ctx, camera);
  /* 实体 */
  entities.forEach(e => e.draw(ctx, camera));
  /* 飘字 */
  dmgFloats.forEach(f => {
    ctx.save();
    ctx.fillStyle = f.big ? '#f0c75e' : (f.spark ? '#ffd27a' : '#fff');
    ctx.font = (f.big ? 'bold 26px' : 'bold 18px') + ' "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.globalAlpha = Math.max(0, 1 - f.t);
    ctx.fillText(String(f.num), f.x - camera.x, f.y - camera.y);
    ctx.restore();
  });
  /* 气泡 */
  drawBubble(ctx);
}

/* =====================================================
   主循环（demo 状态机）
===================================================== */
let lastTime = 0;
function gameLoop(now) {
  const dtSec = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
  lastTime = now;
  if (gameRunning) {
    stateTimer++;
    /* 实体走路/载具移动 */
    entities.forEach(e => e.stepPath(dtSec));
    train.update(dtSec);
    car.update(dtSec);
    camera.update(dtSec);
    updateBubble(dtSec);
    updateFx(dtSec);

    /* 火车到站检测（等对话与战斗播完才下车） */
    if (state === S.TRAIN_RUN && train.arrived && !train._handled && !dlgActive && !inBattle) {
      train._handled = true;
      arriveAtStation();
    }
    if (state === S.CAR_HIGHWAY && car.arrived && !car._handled) {
      car._handled = true;
      if (car._arrivedOnce) return;
      car._arrivedOnce = true;
    }
  }
  render();
  requestAnimationFrame(gameLoop);
}

/* =====================================================
   UI 绑定
===================================================== */
document.getElementById('nextBtn').onclick = () => {
  if (bubble && bubble.typed < bubble.text.length) {
    bubble.typed = bubble.text.length;
    bubble.timer = bubble.text.length / 24;
    return;
  }
  if (nextBtnArmed) {
    nextBtnArmed = false;
    UI.setNextBtn('', false);
    nextLine();
  }
};
document.getElementById('autoBtn').onclick = () => {
  autoPlay = !autoPlay;
  UI.setAutoVisual(autoPlay, autoPlay ? '⏸ 自动对话·已开启' : '⏩ 自动对话');
  if (autoPlay && bubble) {
    /* 立即完成当前气泡并继续 */
    bubble.timer = Math.max(bubble.timer, bubble.text.length / 24 + 0.8);
  }
  if (autoPlay && nextBtnArmed) {
    nextBtnArmed = false;
    UI.setNextBtn('', false);
    nextLine();
  }
};
document.getElementById('btnStart').onclick = () => startGame();
document.getElementById('btnContinue').onclick = () => startGame();
document.getElementById('btnReset').onclick = () => startGame();
document.getElementById('btnReplay').onclick = () => startGame();
document.getElementById('btnBackTitle').onclick = () => { UI.hideEndScreen(); UI.showTitle(); };
window.addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') {
    document.getElementById('nextBtn').onclick();
  }
});

/* 弹窗 / 历史 */
document.getElementById('modal').onclick = e => { if (e.target === e.currentTarget) UI.closeModal(); };
document.addEventListener('closemodal', () => UI.closeModal());
document.getElementById('historyBtn').onclick = () => UI.toggleHistory();

function checkSave() {
  const done = localStorage.getItem('xhs_ch1_done');
  document.getElementById('btnContinue').style.display = 'none';
  document.getElementById('btnReset').style.display = 'none';
  document.getElementById('btnStart').textContent = done ? '重 玩 本 章' : '开 始 游 戏';
}
checkSave();

/* 调试钩子 */
window.__game = {
  start: startGame,
  getState: () => ({ state, dlgIdx, dlgActive, bubble: !!bubble, entities: [...entities.keys()] })
};

requestAnimationFrame(gameLoop);
