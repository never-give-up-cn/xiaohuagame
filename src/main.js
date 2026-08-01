/* =====================================================
   入口：PixiJS 装配 + 剧本引擎 + 开放地图 + 旅行系统 + 自动对话 + 存档
   模式：story（剧情） ↔ map（开放地图） ↔ travel（移动演出）
===================================================== */
import { Application, Container } from 'pixi.js';
import { SECTIONS, CHARACTERS, PLACES } from './data.js';
import { drawScene } from './scenes.js';
import { Stage } from './bones.js';
import { PixelWorld, MAPS } from './world.js';
import { runBattle } from './battle.js';
import { updateTweens } from './tween.js';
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
let mode = 'story';                 // story | map | travel
let activeSection = 'village';
let curIdx = 0;
let running = false;
let pendingMsg = null;
let autoPlay = false;
let currentPlace = 'village';
let currentBg = 'hut';
let sceneUpdater = null;

/* ---- Pixi 初始化 ---- */
const app = new Application();
await app.init({ resizeTo: $('gameArea'), background: '#0c1220', antialias: true });
$('gameArea').insertBefore(app.canvas, $('gameArea').firstChild);

const world = new Container();        // 场景层 + 战斗舞台 + 地图层
const stageLayer = new Container();   // 对话立绘层
const fxLayer = new Container();      // 特效层
app.stage.addChild(world, stageLayer, fxLayer);
const stage = new Stage(null, stageLayer);
const pixelWorld = new PixelWorld(world, app);

/* ---- 场景 ---- */
function setBg(name) {
  currentBg = name;
  sceneUpdater = drawScene(name, world, app.screen.width, app.screen.height);
}
function layout() {
  stage.layout(app.screen.width, app.screen.height);
}
layout();

/* ---- 主循环 ---- */
app.ticker.add(t => {
  const dt = t.deltaMS;
  const dtSec = dt / 1000;
  updateTweens(dt);
  stage.update(dtSec);
  if (mode === 'map') pixelWorld.update(dtSec);
  if (sceneUpdater && mode !== 'map') sceneUpdater(dtSec);
});

let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!running) setBg(currentBg);
    layout();
  }, 250);
});

/* =====================================================
   剧本引擎（按当前分段）
===================================================== */
const SECTION_BG = { village: 'hut', train: 'train', taxi: 'taxi', group: 'group' };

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
  UI.hideDialogBar();
  UI.hideActionBar();
  stage.dimAll();
  UI.pushHistory('narr', null, text);
  if (big) await UI.showFx(text, '');
  else await UI.showNarr(text, div);
}
async function pushAction(text) {
  UI.setSceneDark(false);
  UI.hideDialogBar();
  stage.dimAll();
  UI.showActionBar(text);
  UI.pushHistory('act', null, text);
  await sleep(Math.max(1200, text.length * 32));
  UI.hideActionBar();
}
async function pushThought(id, text) {
  UI.setSceneDark(false);
  UI.hideActionBar();
  const tEl = UI.showDialogBar('tht', id, text);
  stage.show(id, CHARACTERS[id]);
  UI.pushHistory('tht', id, text);
  await UI.typeInto(tEl, text, 22);
  UI.finishDialogType();
  await waitAdvance(1400);
}
async function pushDialogue(id, text) {
  UI.setSceneDark(false);
  UI.hideActionBar();
  const tEl = UI.showDialogBar('dlg', id, text);
  UI.addChip(id);
  stage.show(id, CHARACTERS[id]);
  UI.pushHistory('dlg', id, text);
  await UI.typeInto(tEl, text, 26);
  UI.finishDialogType();
  await waitAdvance();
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
  if (step.bg) setBg(step.bg);

  switch (step.t) {
    case 'narr':   await pushNarr(step.d, step.div, step.big); break;
    case 'act':    await pushAction(step.d); break;
    case 'tht':    await pushThought(step.who, step.d); break;
    case 'dlg':    await pushDialogue(step.who, step.d); break;
    case 'sys':    await UI.showSysTxt(step.d); break;
    case 'battle':
      await runBattle({ app, world, stageLayer, fxLayer, setBg, get currentBg() { return currentBg; } });
      stage.clear();
      break;
    case 'endSection':
      currentPlace = step.map;
      saveState();
      running = false;
      if (step.next === 'map') {
        await sleep(600);
        showMap(currentPlace);
      } else {
        await sleep(600);
        playSection(step.next);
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
   像素开放地图 + 自由行走
===================================================== */
function showMap(placeId) {
  mode = 'map';
  currentPlace = placeId;
  stage.clear();
  UI.hideDialogBar();
  UI.setNextBtn('', false);
  const m = MAPS[placeId];
  pixelWorld.setOnTrigger(onMapTrigger);
  pixelWorld.loadMap(m.rows, m.meta, m.spawn);
  updateBanner();
}

/* 走到触发点：站台 → 火车段；出租车点 → 出租车段 */
function onMapTrigger(type) {
  if (type === 'S') travelSection('train');
  else if (type === 'C') travelSection('taxi');
}

function travelSection(key) {
  mode = 'travel';
  updateBanner(`正在前往【${PLACES.find(p => p.id === (key === 'train' ? 'songshan' : 'group')).name}】 ……`);
  pixelWorld.hide();
  playSection(key);
}

function playSection(key) {
  mode = 'story';
  activeSection = key;
  curIdx = 0;
  pixelWorld.hide();
  updateBanner();
  if (!SECTIONS[key].some(s => s.bg)) setBg(SECTION_BG[key] || 'hut');
  updateProgress();
  UI.setNextBtn('开 始 ▸', true);
  $('nextBtn').disabled = false;
  advance();
}

function updateBanner(text) {
  const b = $('mapBanner');
  if (mode === 'map') {
    const p = PLACES.find(x => x.id === currentPlace);
    const hint = currentPlace === 'village'
      ? '走到<b class="gold">站台</b>乘火车北上（也可以先进小屋看看）'
      : '走到<b class="gold">出租车停靠点</b>，打车前往鹏展大厦';
    b.innerHTML = `📍 <b>${p.name}</b>　—　WASD / 方向键 或 点击地面移动　·　${hint}`;
    b.classList.add('on');
  } else if (text) {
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
        /* 恢复场景背景 */
        const sec = SECTIONS[activeSection];
        for (let i = Math.max(0, curIdx - 1); i >= 0; i--) {
          if (sec[i] && sec[i].bg) { setBg(sec[i].bg); break; }
        }
        playSection(activeSection, true);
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
  stage.clear();
  pixelWorld.hide();
  UI.hideDialogBar();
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

/* ---- 键盘：地图自由行走 + 剧情推进 ---- */
window.addEventListener('keydown', e => {
  if (mode === 'map') {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's'].includes(e.key)) {
      pixelWorld.keyDown(e.key);
      e.preventDefault();
    }
    return;
  }
  if (e.key === 'Enter' || e.key === ' ') {
    if (!resolvePending() && !running && $('nextBtn').style.display !== 'none') advance();
  }
});
window.addEventListener('keyup', e => {
  pixelWorld.keyUp(e.key);
});

/* ---- 点击地面移动 ---- */
app.canvas.addEventListener('pointerdown', e => {
  if (mode !== 'map') return;
  const rect = app.canvas.getBoundingClientRect();
  pixelWorld.tap(e.clientX - rect.left, e.clientY - rect.top);
});

/* 调试钩子（测试/调试用） */
window.__game = {
  onMapTrigger, showMap, travelSection, playSection,
  getState: () => ({ mode, currentPlace, activeSection, curIdx }),
  getPlayer: () => pixelWorld.getPos()
};

checkSave();
