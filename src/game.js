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
let bubble = null;          // {who, text, typed, timer, done, tht}
function hideBubble() { bubble = null; }
function typeInto(who, text, tht, done) {
  bubble = { who, text, tht: !!tht, typed: 0, done, timer: 0 };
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
  const isTht = bubble.tht;
  const p = e.getPos();
  const sx = p.x - camera.x, sy = p.y - camera.y;
  const BW = Math.min(400, VIEW_W * 0.5);
  const nameH = 22;
  const shown = (isTht ? '💭 ' : '') + bubble.text.slice(0, Math.floor(bubble.timer * 24));
  const charsPerLine = Math.floor((BW - 28) / 15);
  const lines = Math.max(1, Math.ceil(shown.length / charsPerLine));
  const estH = nameH + 10 + lines * 22 + 12;

  const bx = Math.max(BW / 2 + 8, Math.min(VIEW_W - BW / 2 - 8, sx));
  const by = Math.max(20, sy - 52 - estH);

  ctx2.save();
  /* 框 */
  ctx2.fillStyle = isTht ? 'rgba(42,34,64,0.96)' : 'rgba(20,26,44,0.95)';
  ctx2.strokeStyle = isTht ? '#8a6fc0' : '#d4af37';
  ctx2.lineWidth = 2;
  ctx2.setLineDash(isTht ? [6, 4] : []);
  roundRect(ctx2, bx - BW / 2, by, BW, estH, 12);
  ctx2.fill();
  ctx2.stroke();
  ctx2.setLineDash([]);
  /* 尾巴 */
  const tailX = bx;
  ctx2.beginPath();
  ctx2.moveTo(tailX - 8, by + estH);
  ctx2.lineTo(tailX, by + estH + 12);
  ctx2.lineTo(tailX + 8, by + estH);
  ctx2.closePath();
  ctx2.fill();
  /* 名字 */
  ctx2.fillStyle = isTht ? '#c9a7ff' : c.color;
  ctx2.font = 'bold 13px "Microsoft YaHei", sans-serif';
  ctx2.textAlign = 'left';
  ctx2.fillText((isTht ? '💭 ' : '') + c.name + (isTht ? ' · 心理活动' : ' · ' + c.role), bx - BW / 2 + 14, by + 18);
  /* 文本 */
  ctx2.fillStyle = isTht ? '#d9c6ff' : '#e9e6df';
  ctx2.font = (isTht ? 'italic ' : '') + '15px "Microsoft YaHei", sans-serif';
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
  UI.pushHistory(line.who ? (line.tht ? 'tht' : 'dlg') : 'narr', line.who, line.text);
  typeInto(line.who, line.text, line.tht, () => {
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

/* ---- 剧情对话文本（取自小说第一~四章） ---- */
/* 第1章 · 家里：任务戏 */
const TALK_HOME = [
  { who: 'linOld', text: '这是你去北非的酬劳。' },
  { who: 'linYi', text: '妈拉个X的！任务那么危险，敌人那么强大，委托人获利那么丰厚——到头来，就这两百块？！每次都是九死一生，拿到手的却是五十、一百……这还好，还有三块两块的时候！', tht: true },
  { who: 'linYi', text: '跟着老头学了十五年的功夫，读了十五年的书，怎么也算个文武全才吧？放古代那也是双榜状元！却被当力工一样使唤……听说城里盖房子一年能拿好几万，自己死去活来的，一年不过千八百块……', tht: true },
  { who: 'linYi', text: '老头子，你不会是耍我吧？二百块？我很怀疑你是不是在克扣我的酬劳！' },
  { who: 'linOld', text: '有钱拿就不错了，你以为现在的钱是这么好赚的？怎么？不想要？不想要就还给我，我好久没去村头王寡妇家的小吃部打牙祭了！' },
  { who: 'linYi', text: '我很想狂揍眼前这个瘦干瘪的老头一顿……但我更知道，动手的结果就是被揍。', tht: true },
  { who: 'linYi', text: '这老头的功夫到底有多厉害？每次陪他练功，他都不使出全力——我升一个档次，他也跟着升一个档次……十五年，一次都没赢过。', tht: true },
  { who: 'linOld', text: '好了，这些年你也历练得差不多了。那一件大事，也差不多是时候了。' },
  { who: 'linOld', text: '这个任务你做好了——一辈子，就不愁吃喝了！' },
  { who: 'linYi', text: '真的假的？！' },
  { who: 'linOld', text: '我什么时候骗过你？你去不去？不去我换人了！' },
  { who: 'linYi', text: '一个任务能吃一辈子，傻子才不去！就算是龙潭虎穴……拼了也值！', tht: true },
  { who: 'linYi', text: '去，我当然去！' },
  { who: 'linOld', text: '恩，那你去吧。你去松山市，鹏展集团，找一个叫楚鹏展的人，他会告诉你接下来要做什么。' },
  { who: 'linOld', text: '不过你可要想好了——一旦接下了这个任务，就一定要做下去，中途可不能退出！' },
  { who: 'linYi', text: '为什么？有危险还不让人跑路啊？' },
  { who: 'linOld', text: '小逸啊，老子养了你十五年，供你吃，供你喝，给你买笔记本电脑，给你买3G网卡……让你做点儿事你就这么多问题，你别逼我！' },
  { who: 'linYi', text: '靠！前三年你养我，六岁开始就是我做饭，我劈柴，我编草鞋赚钱养你——你也别逼我！' },
  { who: 'linOld', text: '你半夜偷摸用电脑看黄片，别以为我不知道！你还对着电脑……' },
  { who: 'linYi', text: '再让他说下去，指不定会抖出什么少儿不宜的画面来……认栽！', tht: true },
  { who: 'linYi', text: '好吧……我去……我不跑路，行了吧？！' },
  { who: 'linOld', text: '这才乖嘛！' }
];
/* 第1~2章 · 火车：拉环骗局 + 王心妍提醒 */
const TALK_TRAIN = [
  { who: 'mazi', text: '“啪”——男人拉开一罐可乐，将拉环随手扔在了桌上。' },
  { who: 'pingtou', text: '（捡起拉环摆弄）哇！哇！哇塞！一等奖！！' },
  { who: 'mazi', text: '给我，这是我的……' },
  { who: 'pingtou', text: '什么你的？哪儿写你名字了？你名叫一等奖啊？' },
  { who: 'mazi', text: '不是……我不是叫一等奖……那个一等奖的拉环是我丢的……' },
  { who: 'pingtou', text: '你也说了，是你丢的。你既然丢了，那谁捡到就是谁的了！' },
  { who: 'mazi', text: '哎，你这人怎么能这样呢？这位先生，您看起来像一位学者，您给评评理，哪有他这样的啊，这不是耍无赖么？' },
  { who: 'yanjing', text: '唔……我是一位大学老师，既然你们两个都信任我，那我就给你们评评理吧。' },
  { who: 'yanjing', text: '按理说吧，这拉环是这位大兄弟从饮料罐上拉下来的，东西应该是他的……不过呢，既然已经丢掉了，又被这位兄弟捡到了，那就应该属于后来这位兄弟的了……' },
  { who: 'yanjing', text: '依我看，不如这样——你们两个平分了这奖，这样谁也不吃亏！' },
  { who: 'pingtou', text: '分啊……行，那就分。' },
  { who: 'yanjing', text: '这上面写了，一等奖是十万元，扣掉百分之二十的个人所得税后剩余八万。但领奖比较麻烦——你们谁去领奖，就给另一个人三万块钱吧，然后自己去领奖，你们看这个主意怎么样？' },
  { who: 'mazi', text: '行！能拿到钱是点儿是钱——你给我三万吧，然后你去领奖！' },
  { who: 'pingtou', text: '这……我也没带那么多钱啊！要不你给我三万，你去领奖也成！' },
  { who: 'mazi', text: '我也没有啊！这可怎么办啊……老师，您再帮我们想想办法吧，我俩都没带那么多钱啊！' },
  { who: 'yanjing', text: '哎，要不这样吧，问问别人……小兄弟，这可是千载难逢的发财好机会啊！你有没有钱，先给他们一人三万，然后你拿着拉环去领奖，一下子就能赚两万！还有比这更赚钱的路子了么？要不是我没带钱，这好事儿我就自己得了……' },
  { who: 'linYi', text: '麻子脸是甲方，小平头是乙方，眼镜男是托——三个人，一伙的。小爷我虽然在深山里长大，可也不是傻子，就凭这三个不入流的骗子，也想糊弄我？', tht: true },
  { who: 'wangxinyan', text: '（急得直踢林逸的腿）这傻小子……可别上当了呀！', tht: true },
  { who: 'linYi', text: '咦？身边的姑娘轻轻踢了我一脚，用眼神示意我别上当……嗯，大城市的人，也不全是冷漠的嘛。', tht: true },
  { who: 'linYi', text: '（装作没感觉到）我？我可以么？' },
  { who: 'yanjing', text: '可以，现在这个好事儿就降临在了你的头上！' },
  { who: 'linYi', text: '（刚要再说什么，腿上又被踢了一下——那姑娘一脸焦急。而对面的小平头似乎察觉了什么，大声咳嗽起来，狠狠瞪了她一眼。姑娘吓得脸色一白，低下头去，却依然用脚踢着自己，给林逸预警。）', tht: true },
  { who: 'linYi', text: '呵……装傻谁不会？正好陪你们玩玩。', tht: true },
  { who: 'linYi', text: '我这只有四万九，没有那么多啊！' },
  { who: 'mazi', text: '只有四万九啊，是不是有点儿少了？咱们一人能分到多少啊？' },
  { who: 'pingtou', text: '四万九除以二，就是两万四千五……不少了！' },
  { who: 'mazi', text: '两万四千五啊？行，我同意了！给钱吧！' },
  { who: 'linYi', text: '（打开背包，取出报纸包着的小包，一层层打开，里面露出五叠捆好的钞票）这是四万九，就这些了……你们数一下吧。' },
  { who: 'mazi', text: '好的，好的！' },
  { who: 'pingtou', text: '（像饿狼一样把钞票瓜分干净，把拉环递了过来）给你，收好了！' },
  { who: 'linYi', text: '（小心地把拉环收在身上，像珍宝一样）呵……就看你们能得意到几时。', tht: true },
  { who: 'wangxinyan', text: '（看着林逸那兴奋得中了奖一样的样子，无奈地叹了口气）这人……真是没救了。', tht: true }
];
/* 第3章 · 到站：王心妍 */
const TALK_GROUND = [
  { who: 'linYi', text: '下了火车，看着火车站里那些华丽的建筑——虽然十年前曾来过一次，可十年后的今天，松山已经发生了翻天覆地的变化。', tht: true },
  { who: 'wangxinyan', text: '等一下！你不会是想着要去兑奖吧？' },
  { who: 'linYi', text: '哦，你说这个呀？（从口袋里掏出拉环，随手扔在了路边）' },
  { who: 'wangxinyan', text: '啊？！你……你给扔了？！' },
  { who: 'linYi', text: '恩，扔了。本来就是假的，留着也没用。' },
  { who: 'wangxinyan', text: '你知道是假的？那你还把钱给他们？！' },
  { who: 'linYi', text: '（打开背包，里面居然有七八捆钞票）这就是刚才的钱。那个眼镜男手里还有三万，被我一块儿拿过来了。' },
  { who: 'wangxinyan', text: '嗄？！你……你把他们骗的钱全拿回来了？！' },
  { who: 'linYi', text: '怎么这个表情？不会是想去举报我偷窃吧？你的正义感蛮强的。' },
  { who: 'wangxinyan', text: '当然不会。（脸色一红）' },
  { who: 'linYi', text: '不过之前真的谢谢你，像你这样的女孩子不多了。一会儿请你吃个饭？' },
  { who: 'wangxinyan', text: '不了……我家人在出站口等我呢。' },
  { who: 'linYi', text: '那就不打扰了。（泡妞这东西是个技术活，讲求随缘，太刻意就适得其反了）', tht: true }
];
/* 第3章 · 出租车 */
const TALK_HIGHWAY = [
  { who: 'driver', text: '小伙子，你去哪里啊？' },
  { who: 'linYi', text: '（递纸条）去这个地址。' },
  { who: 'driver', text: '（看纸条，脸绿了）松山市光明大道36号，鹏展大厦，距离11.2公里，走新二环桥……连路线都给设计好了，这还黑谁去呀？' },
  { who: 'driver', text: '坐好了，走新二环桥，一会儿就到！' }
];
/* 第4章 · 大厦：保安 + 李福 + 楚鹏展 */
const TALK_TOWER = [
  { who: 'baoanA', text: '先生，您要找谁？' },
  { who: 'linYi', text: '还是大城市正规啊，还有保安……不过这保安也就是个花架子，还不如二狗子厉害呢——二狗子一拳能打死一头牛，这保安可比牛差远了。', tht: true },
  { who: 'linYi', text: '等下啊，我看看……我找楚鹏展。' },
  { who: 'baoanA', text: '楚鹏展？是谁？这名字怎么这么熟悉呢？' },
  { who: 'baoanB', text: '（拉小保安）董事长啊！别乱说话，被队长听到了小心被炒鱿鱼！' },
  { who: 'baoanB', text: '你找楚董事长干什么？' },
  { who: 'linYi', text: '不是我找他，是我家老头子叫我找他。' },
  { who: 'baoanB', text: '董事长没在，你走吧……' },
  { who: 'linYi', text: '不就是看我穿得土气么？狗眼看人低！', tht: true },
  { who: 'linYi', text: '既然没在，那我就进去等他！' },
  { who: 'baoanA', text: '等等，你不能进去！' },
  { who: 'chupengzhan', text: '（电梯门打开，略显富态的中年男人自语）算时间应该差不多了，小逸这孩子怎么还不和我联系呢？李福，要不你直接开车去车站接一下吧。' },
  { who: 'lifu', text: '（快步走来，打量林逸）你……你就是林逸？' },
  { who: 'linYi', text: '是我。' },
  { who: 'lifu', text: '你好！我是楚董事长的秘书，李福。董事长正要我去火车站接您，没想到您已经到了！' },
  { who: 'linYi', text: '没关系，就当熟悉熟悉路了。（你敬着我，我也敬着你）', tht: true },
  { who: 'lifu', text: '董事长就在那边，请跟我这边走。' },
  { who: 'chupengzhan', text: '（大踏步走来，十分亲切地伸出右手）林逸吧？' },
  { who: 'linYi', text: '楚先生，您好！' },
  { who: 'chupengzhan', text: '林先生！我也知道，或许让你屈尊去做这些事情让你有些为难……' },
  { who: 'linYi', text: '不屈尊……我在家里编草鞋一个月才赚几百块，老头子说这个任务够我吃一辈子了……' },
  { who: 'chupengzhan', text: '什么？编草鞋？（一脸发愣）' },
  { who: 'chupengzhan', text: '（无奈摇头）以后你的工资是每个月三万块，包含你上学的学费和日常花销。具体情况，我们去楼上谈吧。' },
  { who: 'linYi', text: '三万？老头子不说几千块么？！' },
  { who: 'chupengzhan', text: '（微微一笑）请这边来，我们去楼上谈。' }
];

/* =====================================================
   流程控制
===================================================== */
function setState(s) {
  state = s;
  stateTimer = 0;
}

/* 开场：家里（第1章任务戏） */
function startGame() {
  UI.hideTitle();
  UI.hideEndScreen();
  unlockRegion('village');
  unlockRegion('station_area');
  entities.clear();
  train.passengers = [];
  car.passengers = [];
  /* 家：小屋（土炕上，林老头磕着茴香豆） */
  addEntity('linYi', -7, -2, 'right');
  addEntity('linOld', -8, -3, 'left');
  camera.follow(entities.get('linYi'));
  camera.x = -7 * TILE - 200; camera.y = -2 * TILE - 200;
  state = S.PLATFORM_TALK;
  stateTimer = 0;
  gameRunning = true;
  playDialogue(TALK_HOME, () => {
    UI.setNextBtn('', false);
    walkToStation();
  });
}

/* 林逸走出家门，沿小路走向火车站 */
async function walkToStation() {
  setState(S.BOARD_TRAIN);
  UI.updateBanner('林逸背起行囊，走出家门，向村口的火车站走去……');
  const lin = entities.get('linYi');
  await lin.moveTo(-8, 1, 150);      // 走出门口
  await lin.moveTo(8, 5, 150);       // 沿路走到火车站
  await lin.moveTo(9, 6, 150);       // 走到站台
  UI.updateBanner('登上北上的列车……');
  await sleep(900);
  boardTrain();
}

/* 林逸走上火车 */
function boardTrain() {
  UI.updateBanner('');
  const lin = entities.get('linYi');
  /* 火车出现 */
  train.x = 8 * TILE;
  train.y = 6 * TILE;
  train.speed = 0;
  train.arrived = false;
  train.paused = true;
  camera.follow(train);
  /* 上车（绑定乘客：林逸 + 骗子三人 + 王心妍） */
  lin.unbind();
  const seats = [
    { id: 'linYi', off: -26 },
    { id: 'mazi', off: -13 },
    { id: 'pingtou', off: 0 },
    { id: 'yanjing', off: 13 },
    { id: 'wangxinyan', off: 26 }
  ];
  seats.forEach(s => {
    let e = entities.get(s.id);
    if (!e) e = addEntity(s.id, 9, 6, 'right');
    e.bind(train, s.off, -10);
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

/* 到站下车（第3章：王心妍追上来说话） */
async function arriveAtStation() {
  setState(S.ARRIVE_STOP);
  await sleep(1200);
  UI.updateBanner('“松山车站到了，请下车的乘客做好准备。”广播响起，列车缓缓停靠。');
  /* 下车 */
  const lin = entities.get('linYi');
  lin.unbind();
  lin.x = (20) * TILE + TILE / 2;
  lin.y = 6 * TILE + TILE;
  lin.dir = 'down';
  ['mazi', 'pingtou', 'yanjing'].forEach(id => {
    const e = entities.get(id);
    if (e) { e.unbind(); entities.delete(id); }
  });
  /* 王心妍也下车（站在站台） */
  const wxy = entities.get('wangxinyan');
  if (wxy) {
    wxy.unbind();
    wxy.x = (18) * TILE + TILE / 2;
    wxy.y = 6 * TILE + TILE;
    wxy.dir = 'left';
  }
  camera.follow(lin);
  setState(S.PEOPLE_OFF);
  await sleep(900);
  UI.updateBanner('');
  playDialogue(TALK_GROUND, async () => {
    UI.setNextBtn('', false);
    /* 王心妍离开，林逸走向停车场 */
    if (entities.has('wangxinyan')) entities.delete('wangxinyan');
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

/* 到达鹏展大厦（第4章：保安 + 李福 + 楚鹏展） */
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
  /* 李福与楚鹏展（电梯口走出，稍后登场） */
  addEntity('lifu', 41, 12, 'right');
  addEntity('chupengzhan', 42, 12, 'left');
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
