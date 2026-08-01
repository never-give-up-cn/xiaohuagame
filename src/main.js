/* =====================================================
   入口：PixiJS 装配 + 剧本引擎 + 开放地图 + 旅行系统 + 自动对话 + 存档
   模式：story（剧情） ↔ map（开放地图） ↔ travel（移动演出）
===================================================== */
import { Application, Container, Graphics, Text as PText } from 'pixi.js';
import { SECTIONS, CHARACTERS } from './data.js';
import { PixelWorld, SCENES, TRAIN_PATH } from './world.js';
import { runBattle } from './battle.js';
import { updateTweens, tween } from './tween.js';
import * as UI from './ui.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const $ = UI.$;

/* 全局错误捕获（生产调试用） */
window.addEventListener('unhandledrejection', e => {
  console.error('⚠ UNHANDLED REJECTION:', e.reason && (e.reason.stack || e.reason.message || e.reason));
});
window.addEventListener('error', e => {
  console.error('⚠ GLOBAL ERROR:', e.error ? (e.error.stack || e.error.message) : e.message);
});

/* ---- 状态 ---- */
let mode = 'story';                 // story | travel
let activeSection = 'village';
let curIdx = 0;
let running = false;
let pendingMsg = null;
let autoPlay = false;
let currentPlace = 'village';

/* ---- Pixi 初始化 ---- */
const app = new Application();
await app.init({ resizeTo: $('gameArea'), background: '#0c1220', antialias: true });
$('gameArea').insertBefore(app.canvas, $('gameArea').firstChild);

const world = new Container();        // 像素场景层
const fxLayer = new Container();      // 特效层
app.stage.addChild(world, fxLayer);
const pixelWorld = new PixelWorld(world, app);

/* =====================================================
   头顶气泡对话框（RPG 冒泡式）
===================================================== */
const dialogLayer = new Container();
app.stage.addChild(dialogLayer);
let bubble = null;

function hideBubble() {
  if (bubble) { dialogLayer.removeChild(bubble); bubble = null; }
}

/* Pixi Text 打字机 */
function typePixi(txtObj, text, speed) {
  return new Promise(resolve => {
    let i = 0;
    const sp = text.length > 60 ? Math.max(8, speed - 10) : speed;
    const timer = setInterval(() => {
      i++;
      txtObj.text = text.slice(0, i);
      if (i >= text.length) { clearInterval(timer); resolve(); }
    }, sp);
    txtObj._typeTimer = timer;
  });
}

/* 显示说话人头顶的气泡（像素小人头顶） */
async function showBubble(who, type, text) {
  hideBubble();
  const c = CHARACTERS[who];
  const pos = pixelWorld.getCharPos(who);
  if (!pos) return;
  const w = app.screen.width;
  const BW = Math.min(400, w * 0.5);
  const pad = 14, nameH = 24;
  const isThought = type === 'tht';

  const wrap = new Container();
  const nameTxt = new PText({
    text: isThought ? '💭 ' + c.name + ' · 心理活动' : c.name + ' · ' + c.role,
    style: { fontSize: 13, fontWeight: '700', fill: isThought ? 0xc9a7ff : c.color }
  });
  nameTxt.x = pad; nameTxt.y = 9;

  const bodyTxt = new PText({
    text: '',
    style: {
      fontSize: 15,
      fill: isThought ? 0xd9c6ff : 0xe9e6df,
      fontStyle: isThought ? 'italic' : 'normal',
      wordWrap: true, wordWrapWidth: BW - pad * 2, lineHeight: 23
    }
  });
  bodyTxt.x = pad; bodyTxt.y = 9 + nameH;

  /* 高度估算：按行数 */
  const charsPerLine = Math.floor((BW - pad * 2) / 15);
  const lines = Math.max(1, Math.ceil(text.length / charsPerLine));
  const estH = nameH + 12 + lines * 23 + pad;

  const bg = new Graphics();
  bg.roundRect(0, 0, BW, estH, 13);
  bg.fill(isThought ? 0x2a2240 : 0x141c30, 0.95);
  bg.roundRect(0, 0, BW, estH, 13);
  bg.stroke({ width: 2, color: isThought ? 0x8a6fc0 : 0xd4af37 });
  /* 尾巴指向说话人 */
  const tailX = Math.min(BW * 0.62, Math.max(24, BW * 0.3));
  bg.moveTo(tailX - 8, estH - 1);
  bg.lineTo(tailX, estH + 11);
  bg.lineTo(tailX + 8, estH - 1);
  bg.closePath();
  bg.fill(isThought ? 0x2a2240 : 0x141c30, 0.95);

  wrap.addChild(bg, nameTxt, bodyTxt);

  /* 定位：像素小人头顶（小人高约 24px*scale） */
  const bx = Math.max(BW / 2 + 8, Math.min(w - BW / 2 - 8, pos.x));
  const by = pos.y - 56 - estH / 2;
  wrap.position.set(bx - BW / 2, Math.max(20, by));
  wrap.alpha = 0;
  wrap.scale.set(0.85);
  dialogLayer.addChild(wrap);
  tween(wrap, { alpha: 1 }, 180);
  tween(wrap.scale, { x: 1, y: 1 }, 230, { ease: 'easeOutBack' });
  bubble = wrap;

  await typePixi(bodyTxt, text, 24);
  await waitAdvance(isThought ? 1500 : undefined);
  hideBubble();
}

/* ---- 主循环 ---- */
app.ticker.add(t => {
  const dt = t.deltaMS;
  const dtSec = dt / 1000;
  updateTweens(dt);
  pixelWorld.update(dtSec);
});

/* =====================================================
   剧本引擎（按当前分段）
===================================================== */
function updateProgress() {
  const sec = SECTIONS[activeSection];
  const pct = Math.round(curIdx / sec.length * 100);
  UI.setProgress(pct);
}
function saveState() {
  localStorage.setItem('xhs_ch1', JSON.stringify({
    v: 2, section: activeSection, idx: curIdx,
    entered: UI.getEntered(), place: currentPlace
  }));
}
function clearState() {
  localStorage.removeItem('xhs_ch1');
  localStorage.removeItem('xhs_ch1_done');
}

async function pushNarr(text, div, big) {
  UI.setSceneDark(true);
  hideBubble();
  UI.hideActionBar();
  UI.pushHistory('narr', null, text);
  if (big) await UI.showFx(text, '');
  else await UI.showNarr(text, div);
}
async function pushAction(text) {
  UI.setSceneDark(false);
  hideBubble();
  UI.showActionBar(text);
  UI.pushHistory('act', null, text);
  await sleep(Math.max(1200, text.length * 32));
  UI.hideActionBar();
}
async function pushThought(id, text) {
  UI.setSceneDark(false);
  UI.hideActionBar();
  UI.pushHistory('tht', id, text);
  await showBubble(id, 'tht', text);
}
async function pushDialogue(id, text) {
  UI.setSceneDark(false);
  UI.hideActionBar();
  UI.addChip(id);
  UI.pushHistory('dlg', id, text);
  await showBubble(id, 'dlg', text);
}

function waitAdvance(autoDelay) {
  return new Promise(res => {
    pendingMsg = { _next: res };
    UI.setNextBtn('继 续 ▸', true);
    $('nextBtn').disabled = false;
    if (autoPlay) {
      pendingMsg._auto = setTimeout(() => { pendingMsg = null; res(); }, autoDelay || 1100);
    }
  });
}

async function advance() {
  if (running) return;
  running = true;
  $('nextBtn').disabled = true;

  const sec = SECTIONS[activeSection];
  const step = sec[curIdx];
  if (!step) { running = false; return; }
  curIdx++;
  saveState();
  updateProgress();

  switch (step.t) {
    case 'narr':   await pushNarr(step.d, step.div, step.big); break;
    case 'act':    await pushAction(step.d); break;
    case 'tht':    await pushThought(step.who, step.d); break;
    case 'dlg':    await pushDialogue(step.who, step.d); break;
    case 'sys':    await UI.showSysTxt(step.d); break;
    case 'battle':
      hideBubble();
      await runBattle({ app, pixelWorld, fxLayer });
      hideBubble();
      break;
    case 'endSection':
      saveState();
      running = false;
      await sleep(600);
      if (step.next === 'move') {
        await doAutoMove(step.to);
      } else if (step.next === 'group') {
        playSection('group');
      }
      return;
    case 'endChapter':
      UI.setNextBtn('', false);
      saveState();
      localStorage.setItem('xhs_ch1_done', '1');
      UI.showEndScreen();
      running = false;
      return;
  }
  running = false;

  const next = sec[curIdx];
  if (next && ['narr', 'act', 'tht', 'fx', 'sys'].includes(next.t)) {
    await sleep(240);
    advance();
    return;
  } else if (next && next.t === 'battle') {
    UI.setNextBtn('进 入 战 斗 ⚔', true);
  } else if (next) {
    UI.setNextBtn('继 续 ▸', true);
  } else {
    UI.setNextBtn('', false);
  }
  $('nextBtn').disabled = false;
  autoAdvance();
}

function autoAdvance() {
  if (!autoPlay) return;
  setTimeout(() => {
    if (autoPlay && !running && $('nextBtn').style.display !== 'none') {
      if (pendingMsg) { const r = pendingMsg._next; pendingMsg = null; r(); }
      else advance();
    }
  }, 900);
}

function resolvePending() {
  if (!pendingMsg) return false;
  const r = pendingMsg._next;
  clearTimeout(pendingMsg._auto);
  pendingMsg = null;
  r();
  return true;
}

/* =====================================================
   剧情段调度（全自动，剧情固定）
===================================================== */
/* 播放一个剧情段：加载对应俯视场景 + 角色站位 */
function playSection(key) {
  mode = 'story';
  activeSection = key;
  curIdx = 0;
  hideBubble();
  const sc = SCENES[key];
  if (sc) {
    if (sc.train) {
      /* 火车行驶场景：人物坐在火车车顶上 */
      pixelWorld.loadTrainScene(sc.rows, sc.meta, TRAIN_PATH, sc.cast.map(c => c.id));
      currentPlace = key;
    } else {
      pixelWorld.loadScene(sc.rows, sc.meta, sc.cast);
      currentPlace = key;
    }
  } else {
    pixelWorld.hide();
  }
  updateBanner();
  updateProgress();
  UI.setNextBtn('开 始 ▸', true);
  $('nextBtn').disabled = false;
  advance();
}

/* 段间自动移动（剧情驱动，无需操作） */
async function doAutoMove(target) {
  UI.setSceneDark(false);
  hideBubble();
  UI.hideActionBar();
  if (target === 'village_station') {
    /* 山村：林逸自动走向站台 */
    updateBanner('林逸背起行囊，向村口的火车站台走去……');
    const tr = pixelWorld.findTrigger('S');
    await pixelWorld.autoMoveTo(tr.x, tr.y);
    updateBanner('踏上北上的列车……');
    await sleep(800);
    playSection('train');
  } else if (target === 'songshan_taxi') {
    /* 火车到站：下车 → 出站 → 打车 */
    updateBanner('列车缓缓停靠在松山站，乘客们陆续下车……');
    await sleep(1600);
    const sc = SCENES.songshan;
    pixelWorld.loadScene(sc.rows, sc.meta, sc.cast);
    currentPlace = 'songshan';
    updateBanner('松山市火车站 · 出站口……');
    await sleep(1200);
    updateBanner('林逸走向停在路边的出租车……');
    const tr = pixelWorld.findTrigger('C');
    await pixelWorld.autoMoveTo(tr.x, tr.y);
    updateBanner('出租车驶向光明大道36号……');
    await sleep(800);
    playSection('taxi');
  }
}

function updateBanner(text) {
  const b = $('mapBanner');
  if (text) {
    b.innerHTML = text;
    b.classList.add('on');
  } else {
    b.classList.remove('on');
  }
}

/* =====================================================
   自动对话 / 按钮
===================================================== */
function toggleAuto() {
  autoPlay = !autoPlay;
  UI.setAutoVisual(autoPlay, autoPlay ? '⏸ 自动对话·已开启' : '⏩ 自动对话');
  if (autoPlay) {
    if (pendingMsg && !running) resolvePending();
    autoAdvance();
  }
}
$('autoBtn').onclick = toggleAuto;
$('nextBtn').onclick = () => {
  UI.closeHistory();
  if (!resolvePending()) advance();
};

/* =====================================================
   存档 / 标题 / 结束画面
===================================================== */
function checkSave() {
  const has = localStorage.getItem('xhs_ch1');
  const done = localStorage.getItem('xhs_ch1_done');
  $('btnContinue').style.display = (has && !done) ? 'block' : 'none';
  $('btnReset').style.display = has ? 'block' : 'none';
  $('btnStart').textContent = (has && !done) ? '重 新 开 始' : '开 始 游 戏';
}

function startGame(resume) {
  UI.hideTitle();
  UI.hideEndScreen();
  if (resume) {
    try {
      const s = JSON.parse(localStorage.getItem('xhs_ch1'));
      if (s && s.v === 2 && SECTIONS[s.section]) {
        activeSection = s.section;
        curIdx = s.idx;
        currentPlace = s.place || 'village';
        UI.setEntered(s.entered || []);
        UI.renderAllChips();
        playSection(activeSection);
        return;
      }
    } catch (e) { /* ignore */ }
  }
  fullReset();
}

function fullReset() {
  clearState();
  activeSection = 'village';
  curIdx = 0;
  currentPlace = 'village';
  UI.resetEntered();
  UI.history.length = 0;
  pixelWorld.hide();
  hideBubble();
  UI.hideActionBar();
  $('historyPanel').classList.remove('on');
  playSection('village');
}

$('btnStart').onclick = () => fullReset();
$('btnContinue').onclick = () => startGame(true);
$('btnReset').onclick = () => fullReset();
$('btnReplay').onclick = () => fullReset();
$('btnBackTitle').onclick = () => { UI.hideEndScreen(); UI.showTitle(); checkSave(); };

/* 弹窗 / 记录 */
$('modal').onclick = e => { if (e.target === e.currentTarget) UI.closeModal(); };
document.addEventListener('closemodal', () => UI.closeModal());
$('historyBtn').onclick = () => UI.toggleHistory();

/* ---- 键盘：剧情推进（剧情固定，无需操作选择） ---- */
window.addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') {
    if (!resolvePending() && !running && $('nextBtn').style.display !== 'none') advance();
  }
});

/* 调试钩子（测试/调试用） */
window.__game = {
  playSection, doAutoMove,
  getPixelWorld: () => pixelWorld,
  getState: () => ({ mode, currentPlace, activeSection, curIdx }),
  getPlayer: () => pixelWorld.getCharPos('linYi'),
  getTrainInfo: () => pixelWorld.getTrainPos(),
  getWorldInfo: () => ({
    px: pixelWorld.px, py: pixelWorld.py,
    mapW: pixelWorld.map ? pixelWorld.map.w : null,
    mapH: pixelWorld.map ? pixelWorld.map.h : null,
    triggers: pixelWorld.map ? pixelWorld.map.triggers : null
  })
};

checkSave();
