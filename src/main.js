/* =====================================================
   入口：PixiJS 装配 + 剧本引擎 + 自动对话 + 存档
===================================================== */
import { Application, Container } from 'pixi.js';
import { CHAPTER, CHARACTERS } from './data.js';
import { drawScene } from './scenes.js';
import { Stage } from './bones.js';
import { runBattle } from './battle.js';
import { updateTweens } from './tween.js';
import * as UI from './ui.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const $ = UI.$;

/* ---- 状态 ---- */
let curIdx = 0, running = false, pendingMsg = null, autoPlay = false;
let currentBg = 'hut';
let sceneUpdater = null;

/* ---- Pixi 初始化 ---- */
const app = new Application();
await app.init({ resizeTo: $('gameArea'), background: '#0c1220', antialias: true, resolution: 1 });
$('gameArea').insertBefore(app.canvas, $('gameArea').firstChild);

const world = new Container();        // 场景层 + 战斗舞台
const stageLayer = new Container();   // 对话立绘层
const fxLayer = new Container();      // 特效层
app.stage.addChild(world, stageLayer, fxLayer);
const stage = new Stage(null, stageLayer);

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
  updateTweens(dt);
  stage.update(dt / 1000);
  if (sceneUpdater) sceneUpdater(dt / 1000);
});

/* resize：重绘场景 + 重排立绘 */
let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!running) setBg(currentBg);
    layout();
  }, 250);
});

/* =====================================================
   剧本引擎
===================================================== */
function updateProgress() {
  const pct = Math.round(curIdx / CHAPTER.length * 100);
  UI.setProgress(pct);
}
function saveState() {
  localStorage.setItem('xhs_ch1', JSON.stringify({ idx: curIdx, entered: UI.getEntered() }));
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

/* 等待推进：手动点击 / 自动对话 */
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

  const step = CHAPTER[curIdx];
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
      stage.clear();   // 清空回忆战立绘
      break;
    case 'endChapter':
      UI.setNextBtn('', false);
      saveState();
      localStorage.setItem('xhs_ch1_done', '1');
      UI.showEndScreen();
      running = false;
      return;
  }
  running = false;

  const next = CHAPTER[curIdx];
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

/* 自动对话：空闲时自动推进 */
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

/* ---- 自动对话开关 ---- */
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
  if (resume) {
    try {
      const s = JSON.parse(localStorage.getItem('xhs_ch1'));
      if (s) { curIdx = s.idx; UI.setEntered(s.entered || []); }
    } catch (e) { /* ignore */ }
  }
  UI.renderAllChips();
  /* 恢复当前场景背景 */
  for (let i = Math.max(0, curIdx - 1); i >= 0; i--) {
    if (CHAPTER[i] && CHAPTER[i].bg) { setBg(CHAPTER[i].bg); break; }
  }
  UI.setNextBtn('开 始 ▸', true);
  $('nextBtn').disabled = false;
  if (curIdx >= CHAPTER.length) { UI.showEndScreen(); return; }
  advance();
}

function fullReset() {
  clearState();
  curIdx = 0;
  UI.resetEntered();
  UI.history.length = 0;
  stage.clear();
  UI.hideEndScreen();
  UI.hideDialogBar();
  UI.hideActionBar();
  $('historyPanel').classList.remove('on');
  startGame(false);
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

/* 键盘 */
window.onkeydown = e => {
  if (e.key === 'Enter' || e.key === ' ') {
    if (!resolvePending() && !running && $('nextBtn').style.display !== 'none') advance();
  }
};

checkSave();
