/* =====================================================
   DOM UI 层：对话条 / 角色头像条 / 名册 / 详情弹窗 / 对话记录 / 战斗日志
===================================================== */
import { CHARACTERS, RANK_COLOR } from './data.js';

export const $ = id => document.getElementById(id);
export const history = [];

const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---- 打字机 ---- */
export function typeInto(el, text, speed) {
  return new Promise(resolve => {
    let i = 0;
    const sp = text.length > 60 ? Math.max(8, speed - 10) : speed;
    const timer = setInterval(() => {
      i++;
      el.textContent = text.slice(0, i);
      if (i >= text.length) { clearInterval(timer); resolve(); }
    }, sp);
    el._typeTimer = timer;
  });
}

/* ---- 按钮与进度 ---- */
export function setNextBtn(label, show) {
  const b = $('nextBtn');
  b.textContent = label;
  b.style.display = show ? 'block' : 'none';
}
export function setProgress(pct) {
  $('progressFill').style.width = pct + '%';
  $('progressText').textContent = pct + '%';
}

/* ---- 角色头像条 ---- */
let entered = [];
export function resetEntered() { entered = []; }
export function getEntered() { return entered; }
export function setEntered(arr) { entered = arr || []; }

export function addChip(id) {
  if (entered.includes(id)) return;
  entered.push(id);
  const c = CHARACTERS[id];
  if (!c) return;
  const chip = document.createElement('div');
  chip.className = 'chip';
  chip.innerHTML = `<div class="mini" style="background:${c.color}">${c.char}</div>
    <div><div class="nm">${c.name}</div><div class="lv">${c.level.split('·')[0]}</div></div>`;
  chip.onclick = () => openModal(id);
  $('charBar').appendChild(chip);
}
export function renderAllChips() {
  $('charBar').innerHTML = '';
  entered.forEach(id => addChip(id));
}

/* ---- 对话条 ---- */
export function showDialogBar(type, who, text) {
  const bar = $('dialogBar');
  bar.classList.remove('hide', 'tht');
  if (type === 'tht') bar.classList.add('tht');
  const c = CHARACTERS[who];
  if (type === 'tht') {
    $('dAvatar').textContent = '💭';
    $('dAvatar').style.background = 'rgba(201,167,255,.16)';
    $('dName').innerHTML = `<span style="color:${c.color}">${c.name}</span><span class="role">心理活动</span>`;
  } else {
    $('dAvatar').textContent = c.char;
    $('dAvatar').style.background = c.color;
    $('dName').innerHTML = `<span style="color:${c.color}">${c.name}</span><span class="role">${c.role}</span>`;
  }
  $('dText').innerHTML = '<span class="txt"></span><span class="caret"></span>';
  return $('dText').querySelector('.txt');
}
export function hideDialogBar() { $('dialogBar').classList.add('hide'); }
export function finishDialogType() {
  const bar = $('dialogBar');
  bar.querySelector('.caret')?.remove();
  bar.classList.add('done');
}

/* ---- 场景暗化 / 动作条 / 特效 ---- */
export function setSceneDark(on) { $('sceneDark').classList.toggle('on', !!on); }
export function showActionBar(text) {
  const bar = $('actionBar');
  bar.innerHTML = '⚡ ' + text;
  bar.classList.add('on');
}
export function hideActionBar() { $('actionBar').classList.remove('on'); }
export async function showFx(big, sub) {
  const fx = $('uiFx');
  fx.innerHTML = `<div class="bigTxt">${big}</div>${sub ? `<div class="sysTxt" style="margin-top:8px">${sub}</div>` : ''}`;
  await sleep(1300);
  fx.innerHTML = '';
}
export async function showSysTxt(text) {
  $('uiFx').innerHTML = `<div class="sysTxt">◇ ${text}</div>`;
  await sleep(900);
  $('uiFx').innerHTML = '';
}
export async function showNarr(text, div) {
  $('uiFx').innerHTML = `<div class="narrTxt">${div ? '<span class="dv">❖ ❖ ❖ ❖ ❖</span>' : ''}${text}</div>`;
  await sleep(Math.max(1200, text.length * 30));
  $('uiFx').innerHTML = '';
}

/* ---- 对话记录 ---- */
export function pushHistory(type, who, text) { history.push({ type, who, text }); }
export function renderHistory() {
  const p = $('historyPanel');
  if (history.length === 0) {
    p.innerHTML = '<div class="h-empty">（对话记录将显示在这里）</div>';
    return;
  }
  p.innerHTML = history.map(h => {
    const c = h.who ? CHARACTERS[h.who] : null;
    const name = c ? `<b style="color:${c.color}">${c.name}</b>：` : '';
    if (h.type === 'tht')  return `<div class="h-msg"><span class="h-tht">💭 ${name}${h.text}</span></div>`;
    if (h.type === 'act')  return `<div class="h-msg"><span class="h-act">⚡ ${h.text}</span></div>`;
    if (h.type === 'narr') return `<div class="h-msg"><span class="h-narr">${h.text}</span></div>`;
    return `<div class="h-msg">${name}${h.text}</div>`;
  }).join('');
  p.scrollTop = p.scrollHeight;
}
export function toggleHistory() {
  const p = $('historyPanel');
  p.classList.toggle('on');
  if (p.classList.contains('on')) renderHistory();
}
export function closeHistory() { $('historyPanel').classList.remove('on'); }

/* ---- 自动对话开关 ---- */
export function setAutoVisual(on, label) {
  $('autoBtn').textContent = label;
  $('autoBtn').classList.toggle('on', !!on);
}

/* ---- 战斗日志（DOM 浮层） ---- */
export function battleLogMsg(cls, whoName, color, text) {
  const log = $('battleLog');
  const m = document.createElement('div');
  m.className = 'bt-msg ' + cls;
  if (whoName) m.innerHTML = `<span class="w" style="color:${color}">${whoName}</span>` + text;
  else m.textContent = text;
  log.appendChild(m);
  log.scrollTop = log.scrollHeight;
  return m;
}
export function clearBattleLog() { $('battleLog').innerHTML = ''; }
export function showBattleLogWrap(on) { $('battleLogWrap').classList.toggle('on', !!on); }

/* ---- 角色详情弹窗 ---- */
export function openModal(id) {
  const c = CHARACTERS[id];
  const rc = RANK_COLOR[c.rankColor] || '#9aa0a6';
  const statRows = Object.entries(c.stats).map(([k, v]) => `
    <div class="statBar"><span class="sk">${k}</span>
      <div class="tr"><i style="width:${v}%"></i></div><span class="sv">${v}</span></div>`).join('');
  const skills = c.skills.map(s => `<span class="skillChip">${s}</span>`).join('');
  $('modalCard').innerHTML = `
    <button class="mClose" onclick="document.dispatchEvent(new CustomEvent('closemodal'))">✕</button>
    <div class="mHead">
      <div class="mAva" style="background:${c.color}">${c.char}</div>
      <div>
        <div class="mName" style="color:${c.color}">${c.name}</div>
        <div>
          <span class="mTag" style="background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.2);color:#98a2b5">${c.role}</span>
          <span class="mTag" style="background:${rc}33;border:1px solid ${rc};color:${rc}">${c.level}</span>
        </div>
      </div>
    </div>
    <div class="mRow"><span class="k">职业</span><span class="v">${c.job}</span></div>
    <div class="mRow"><span class="k">修为境界</span><span class="v" style="color:${rc};font-weight:700">${c.level}</span></div>
    <div class="mRow"><span class="k">所属势力</span><span class="v">${c.faction}</span></div>
    <div class="mRow"><span class="k">武器</span><span class="v">${c.weapon}</span></div>
    <div class="mSec"><h4>▍能力评估</h4>${statRows}</div>
    <div class="mSec"><h4>▍绝招 / 手段</h4>${skills}</div>
    <div class="mSec"><h4>▍人物档案</h4><p>${c.story}</p></div>
    <div class="mSec"><h4>▍当前状态</h4><p style="color:#7ee0a3">${c.status}</p></div>
    ${c.secret ? `<div class="mSec"><h4>▍机密档案 🔒</h4><p style="color:#c9a7ff">${c.secret}</p></div>` : ''}`;
  $('modal').classList.add('on');
}
export function closeModal() { $('modal').classList.remove('on'); }

/* ---- 章节结束 · 名册 ---- */
export function showEndScreen() {
  const rosterIds = ['linYi', 'linOld', 'heimamba', 'mazi', 'pingtou', 'yanjing'];
  const roster = $('roster');
  roster.innerHTML = '';
  rosterIds.forEach(id => {
    const c = CHARACTERS[id];
    const rc = RANK_COLOR[c.rankColor] || '#9aa0a6';
    const card = document.createElement('div');
    card.className = 'rosterCard';
    card.innerHTML = `
      <div class="rAva" style="background:${c.color}">${c.char}</div>
      <div class="rName">${c.name}</div>
      <div class="rJob">${c.job}</div>
      <div class="rLv" style="background:${rc}22;border:1px solid ${rc};color:${rc}">${c.level}</div>
      <div class="rHint">👆 点击查看详细档案</div>`;
    card.onclick = () => openModal(id);
    roster.appendChild(card);
  });
  $('endScreen').classList.add('on');
}
export function hideEndScreen() { $('endScreen').classList.remove('on'); }
export function showTitle() { $('titleScreen').style.display = 'flex'; }
export function hideTitle() { $('titleScreen').style.display = 'none'; }
