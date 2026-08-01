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
  document.getElementById('btnNextChapter').style.display = 'block';
}
document.getElementById('btnNextChapter').onclick = () => {
  UI.hideEndScreen();
  startChapter2();
};

/* =====================================================
   第 5~50 章 · 续章流程（第二章~第十二章）
===================================================== */
/* 通用：布置实体 + 镜头 + 对话 */
function place(id, tx, ty, dir) {
  let e = entities.get(id);
  if (!e) e = addEntity(id, tx, ty, dir);
  else { e.x = tx * TILE + TILE / 2; e.y = ty * TILE + TILE; e.dir = dir || 'down'; }
  return e;
}
async function actText(text) {
  UI.pushHistory('act', null, text);
  UI.updateBanner(text);
  await sleep(Math.max(1400, text.length * 38));
  UI.updateBanner('');
}
async function jump(x, y) { camera.x = x - VIEW_W / 2; camera.y = y - VIEW_H / 2; await sleep(300); }
function followEntity(id) { camera.follow(entities.get(id)); }

/* 第二章 · 第5章：办公室任务真相 */
function startChapter2() {
  unlockRegion('school');
  unlockRegion('villa');
  entities.clear();
  train.passengers = []; car.passengers = [];
  place('linYi', 36, 14, 'up');
  place('lifu', 40, 12, 'left');
  place('chupengzhan', 42, 12, 'right');
  camera.follow(entities.get('linYi'));
  playDialogue(TALK_C2_OFFICE, () => { UI.setNextBtn('', false); ch2_schoolGate(); });
}
const TALK_C2_OFFICE = [
  { who: 'chupengzhan', text: '林先生，以后你的工资是每个月三万块。' },
  { who: 'linYi', text: '三万？老头子不说几千块么？！' },
  { who: 'chupengzhan', text: '从明天开始，福伯会安排你进入松山第一高中的高三五班，和小女楚梦瑶一个班级，每天同她一起上学放学，照顾她的生活，回家后指导她的功课……说白了，其实就是和她做个伴儿。' },
  { who: 'linYi', text: '伴读？保姆？' },
  { who: 'chupengzhan', text: '你也可以这么理解，事实上也是这样。' },
  { who: 'linYi', text: '（心理）这就是老头子说的超级任务？骂了隔壁的，自己不会被忽悠了吧？不过——一个月三万，这任务的危险性又低，就当休息了！' , tht: true},
  { who: 'chupengzhan', text: '当然，楚梦瑶或许脾气不太好，但是这个孩子本质还是不错的。' },
  { who: 'linYi', text: '好的，我会做好我的本职工作。' },
  { who: 'chupengzhan', text: '（对门外喊）福伯，瑶瑶快放学了，你去接一下，正好带着林先生去熟悉一下环境。' }
];
/* 第二章 · 第6-8章：校门口接楚梦瑶 + 踹钟品亮 + 别墅 */
async function ch2_schoolGate() {
  await actText('福伯驱车来到松山一中门口，正好赶上放学。');
  place('linYi', 71, 21, 'down');
  place('chumengyao', 74, 18, 'down');
  place('chenyushu', 72, 18, 'down');
  place('zhongpinliang', 76, 17, 'left');
  camera.follow(entities.get('linYi'));
  playDialogue(TALK_C2_GATE, () => { UI.setNextBtn('', false); ch2_kick(); });
}
const TALK_C2_GATE = [
  { who: 'zhongpinliang', text: '梦瑶，你等等……梦瑶，我对你是真心的，你就给我一次机会吧！' },
  { who: 'chumengyao', text: '钟品亮，你烦不烦啊？我都告诉过你了，我不喜欢你，你别烦我了！' },
  { who: 'chumengyao', text: '（上了车，看到林逸）你是谁？' },
  { who: 'linYi', text: '你好，我叫林逸。' },
  { who: 'chumengyao', text: '林逸？福伯，他是干什么的？' },
  { who: 'lifu', text: '楚小姐，这是楚先生给您请来的伴读……' },
  { who: 'chumengyao', text: '伴读？谁要伴读了？我不是说要找一个挡箭牌来么？你看他这样的，能给我挡谁？' },
  { who: 'chumengyao', text: '（眼珠一转）好吧，刚才那边那个男生对我纠缠不放，你帮我处理一下吧，处理的好就算你过关了！' }
];
/* 踹钟品亮演出 */
async function ch2_kick() {
  const lin = entities.get('linYi');
  const zhong = entities.get('zhongpinliang');
  await actText('林逸下了车，快步向钟品亮走去。');
  await lin.moveTo(76, 17, 200);
  /* 飞踹演出 */
  await actText('林逸二话不说，抬起腿就照着他的屁沟处来了一脚——');
  zhong.rot = 0.6; zhong.alpha = 0.5;
  floatDmg(zhong.getPos(), '狗啃泥！');
  await sleep(800);
  zhong.rot = 0; zhong.alpha = 1;
  await actText('钟品亮直接栽倒在地上，啃了一嘴泥。');
  const z2 = entities.get('zhongpinliang');
  z2.x = 78 * TILE + TILE / 2; z2.y = 20 * TILE + TILE;
  playDialogue(TALK_C2_KICK, () => { UI.setNextBtn('', false); ch2_villa(); });
}
const TALK_C2_KICK = [
  { who: 'zhongpinliang', text: '谁？不想活了么？敢踢我？' },
  { who: 'zhongpinliang', text: '我记住你长什么样了！明天我就印成海报，让人去各大工地找你——一个民工居然敢踹我，我让他在松山市混不下去！' },
  { who: 'chenyushu', text: '瑶瑶，没看出来，这个林逸挺猛呀，连钟品亮都敢踢？' },
  { who: 'chumengyao', text: '我看他是神经病！' },
  { who: 'chenyushu', text: '瑶瑶，要不你就留下他吧？钟品亮在咱们学校称王称霸，好不容易来了一个不怕他的愣头青，这以后可有的好玩了！' }
];
/* 第二章 · 别墅 */
async function ch2_villa() {
  await actText('福伯驱车来到楚梦瑶的别墅。');
  place('linYi', 70, -4, 'up');
  place('chumengyao', 68, -6, 'down');
  place('chenyushu', 72, -6, 'down');
  camera.follow(entities.get('linYi'));
  playDialogue(TALK_C2_VILLA, () => { UI.setNextBtn('', false); startChapter3(); });
}
const TALK_C2_VILLA = [
  { who: 'chumengyao', text: '你……你跟着我做什么？' },
  { who: 'linYi', text: '难道我不住在这里么？' },
  { who: 'chumengyao', text: '你这个人倒是挺自作多情的，我的小别墅里还没进过我家人之外的男人呢！' },
  { who: 'lifu', text: '小姐，楚先生说了，您可以将林先生当做自己的哥哥一样融洽相处……所以，林先生从今天开始，就住在别墅里面了。' },
  { who: 'chumengyao', text: '什么！他？我哥哥？开什么玩笑啊！' },
  { who: 'chumengyao', text: '（掏手机）算了，我亲自和爹地说好了！' },
  { who: 'chenyushu', text: '（小声道）箭牌哥，你晚上就睡那边的客房，记住喽——楼上是我和瑶瑶的房间，你可不许上去，不然叫威武将军咬死你！' },
  { who: 'linYi', text: '（心理）威武将军？那是什么玩意？' , tht: true},
  { who: 'chumengyao', text: '（对楼上喊）威武将军，你下来！' },
  { who: 'linYi', text: '（心理）汪汪——一条凶猛的罗威纳犬窜了下来。哼，别说狗了，在深山执行任务时多少只狼都被我一掌拍死打了牙祭……' , tht: true}
];
/* 第三章 · 第9-14章：别墅日常 + 山洞奇遇回忆 */
async function startChapter3() {
  await actText('别墅的第一夜，平静中透着热闹……');
  place('linYi', 68, -8, 'right');
  place('chumengyao', 66, -8, 'right');
  place('chenyushu', 70, -8, 'left');
  camera.follow(entities.get('linYi'));
  playDialogue(TALK_C3_VILLA, () => { UI.setNextBtn('', false); ch3_memory(); });
}
const TALK_C3_VILLA = [
  { who: 'chenyushu', text: '鱼香肉丝给你了！（把甜口的菜推给林逸）' },
  { who: 'linYi', text: '（心理）味道还真是不错，比村头王寡妇家开的小吃部强多了……这有钱人家的大小姐嘴也太刁了点儿吧？' , tht: true},
  { who: 'chumengyao', text: '好辣呀！不过好爽，水呢？水呢？（拿起桌上的橙汁，咕嘟嘟灌了起来）' },
  { who: 'linYi', text: '（心理）这城市里的女孩子就是开放啊，自己喝过的饮料瓶，她拿起来直接嘴对嘴，很猛很暴力！' , tht: true},
  { who: 'chenyushu', text: '（憋着笑）瑶瑶……那饮料……不是我喝的……' },
  { who: 'chumengyao', text: '不是你喝的？什么意思……（脸色剧变）这饮料是你喝的？！' },
  { who: 'linYi', text: '（无辜地点头）' },
  { who: 'chumengyao', text: '靠！（捂着嘴冲向洗手间）呕——' },
  { who: 'chenyushu', text: '瑶瑶……人家那是间接接吻，不会怀孕的啦！' },
  { who: 'chumengyao', text: '怀你个大头鬼呀？你有没有生理常识！' },
  { who: 'linYi', text: '（心理）至于这么大反应么？……（看着满桌美食）看样子她们也不能下来吃了，这些应该都归自己了！' , tht: true}
];
/* 山洞奇遇回忆（第12-14章） */
async function ch3_memory() {
  UI.setSceneDark(true);
  await UI.showNarr('夜里，林逸盘坐在床上，开始修炼起轩辕驭龙诀来。这部功法的来历很特别——是自己从一个山洞里发现的……', true);
  UI.setSceneDark(false);
  await actText('【回忆 · 八岁那年 · 西星山】月圆之夜，林老头把林逸叫到山顶考校功夫——却一脚把他踹下了山谷！');
  await actText('林逸重重摔落，晕了过去。醒来时，眼前竟是一座朱红巨门，上书四个大字：轩辕洞府。');
  await actText('石门缓缓打开——大殿四壁镶满夜明珠，中央高台上，放着一个古香古色的小木盒。');
  await actText('林逸小心翼翼取走盒子，在天明前逃出了山洞。盒子里，是一块神秘玉佩，和一卷丝质秘籍——《轩辕驭龙诀》！');
  place('linYi', 72, -8, 'down');
  camera.follow(entities.get('linYi'));
  playDialogue(TALK_C3_MEMORY, () => { UI.setNextBtn('', false); startChapter4(); });
}
const TALK_C3_MEMORY = [
  { who: 'linYi', text: '（心理）这块玉佩，从此贴身佩戴。每到大事发生之前，它总会微微发热预警……' , tht: true},
  { who: 'linYi', text: '（心理）轩辕驭龙诀，第一阶·天蚕。修炼之后体质明显上升，感觉也比以前敏锐多了——只可惜，还是打不过老头子。' , tht: true},
  { who: 'linYi', text: '（心理）五年过去了，还是没有突破……不过现在，先把这伴读的活儿干好吧！' , tht: true}
];
/* 第四章 · 第15-19章：AV误会 + 阳春面 + 上学 */
async function startChapter4() {
  await actText('第二天清晨，林逸早早起了床，在客厅看电视。');
  place('linYi', 70, -10, 'down');
  place('chenyushu', 72, -8, 'left');
  camera.follow(entities.get('linYi'));
  playDialogue(TALK_C4_AV, () => { UI.setNextBtn('', false); ch4_noodles(); });
}
const TALK_C4_AV = [
  { who: 'linYi', text: '（心理）这卫星电视就是爽啊，这么多频道……咦？本频道属于成人频道，已设置家长锁定，请输入密码。默认密码：000000。' , tht: true},
  { who: 'linYi', text: '（心理）不是吧？这两个小妞家里还有成人频道？！（输入密码）' , tht: true},
  { who: 'chenyushu', text: '（从楼上下来）哈欠……好困啊……（看到客厅站着的林逸，吓了一跳）啊——你这么早站在这里干什么？' },
  { who: 'linYi', text: '我睡不着了，就起来了……' },
  { who: 'chenyushu', text: '（随手拿起遥控器按了电源，电视上猛地出现AV画面）啊——啊——！！！' },
  { who: 'chenyushu', text: '林逸，你居然看这么淫秽的东西！' },
  { who: 'linYi', text: '我说了，不是我……（心理）冤枉啊冤枉！这下跳进黄河也洗不清了！' , tht: true},
  { who: 'chenyushu', text: '哼哼，你的把柄落在了我的手里！你要是不听话，我就和楚伯伯说，你……你在家里对着电视XX！' },
  { who: 'linYi', text: '算你狠。' },
  { who: 'chenyushu', text: '狠么？没有你狠呢！快去给我做饭！' }
];
/* 阳春面（第18章） */
async function ch4_noodles() {
  await actText('林逸系上围裙，和面、拉面、调高汤——两碗香喷喷的阳春面出炉。');
  place('linYi', 68, -9, 'right');
  place('chenyushu', 70, -9, 'left');
  place('chumengyao', 71, -9, 'left');
  camera.follow(entities.get('linYi'));
  playDialogue(TALK_C4_NOODLE, () => { UI.setNextBtn('', false); ch4_school(); });
}
const TALK_C4_NOODLE = [
  { who: 'chenyushu', text: '耶，你用了瑶瑶的围裙，千万别叫她知道呀！（吃面）唔……从来没吃过这么好吃的面条！' },
  { who: 'chumengyao', text: '小舒，你偷吃什么好东西呢，这么香，也不叫我！（坐下就吃）' },
  { who: 'chumengyao', text: '真香呀，好好吃啊……小舒，你是在哪里买的呀？' },
  { who: 'chenyushu', text: '不是我买的……是箭牌哥做的。' },
  { who: 'chumengyao', text: '啊！是他做的？我才不要吃他做的东西！（放下筷子，又忍不住拿起）哼，谁和食物过不去呀，我还就吃！' },
  { who: 'linYi', text: '（心理）这大小姐，还挺有意思的。' , tht: true}
];
/* 上学 + 教务主任（第19-20章） */
async function ch4_school() {
  await actText('七点整，福伯的车准时停在别墅门口。车子来到一中门前，林逸刚想下车——');
  playDialogue(TALK_C4_SCHOOL, () => { UI.setNextBtn('', false); startChapter5(); });
}
const TALK_C4_SCHOOL = [
  { who: 'chumengyao', text: '等一下！你先别下去，等我和小舒进了学校，你再下车！不然该叫人误会了！' },
  { who: 'linYi', text: '行。你是大小姐，你怎么说我就怎么做呗。' },
  { who: 'linYi', text: '（心理）不过福伯，明人不说暗话——楚先生花了这么大价钱雇我来究竟要做什么？不会真的是叫我做楚梦瑶的挡箭牌吧？' , tht: true},
  { who: 'lifu', text: '楚先生交代了：照顾好小姐，不要想太多……尽可能的给她一些爱，这孩子从小就缺少爱……' },
  { who: 'linYi', text: '（心理）缺少爱？自己能给她爱？开什么国际玩笑啊！' , tht: true},
  { who: 'lifu', text: '（对王智峰）林先生，教务处的王主任您认识吧？' },
  { who: 'linYi', text: '（心理）昨天报到时，正巧撞见王主任在办公室做羞羞的事……（笑了笑）放心吧，王主任，我什么都没看见，也什么都没听见。' , tht: true},
  { who: 'wangzhifeng', text: '（抹冷汗）林同学，以后在学校里遇到什么麻烦，可以随时来找我！一会儿你记下我的手机！' }
];
/* 第五章 · 第20-24章：厕所尿战 */
async function startChapter5() {
  await actText('第一节课课间，张乃炮伸腿想绊倒林逸，反被一脚踩在脚背上。');
  place('linYi', 72, 8, 'right');
  place('zhongpinliang', 76, 8, 'left');
  place('chenyushu', 70, 8, 'down');
  place('chumengyao', 71, 8, 'down');
  camera.follow(entities.get('linYi'));
  playDialogue(TALK_C5_SETUP, () => { UI.setNextBtn('', false); ch5_toilet(); });
}
const TALK_C5_SETUP = [
  { who: 'zhongpinliang', text: '小子，知道我们为什么找你么？' },
  { who: 'linYi', text: '知道，因为我昨天踢你屁股了一脚，把你踢了个狗啃屎。' },
  { who: 'zhongpinliang', text: '我靠，你既然知道，还这么嚣张？' },
  { who: 'zhongpinliang', text: '小子，有种的话，跟我们上厕所走一趟！这里是班级，人多，让教务主任看到了，对谁都没有好处。' },
  { who: 'linYi', text: '行呀，正好我想上厕所。' }
];
/* 厕所尿战（第23章） */
async function ch5_toilet() {
  await actText('厕所里，林逸正在放水。钟品亮蹑手蹑脚走到他身后，想要偷袭——');
  await actText('林逸早从玻璃反光里看到了他！猛地一回身——');
  await actText('一股尿流向钟品亮喷去！');
  const zhong = entities.get('zhongpinliang');
  zhong.x = 76 * TILE + TILE / 2; zhong.y = 10 * TILE + TILE;
  zhong.rot = 0.5; zhong.alpha = 0.6;
  floatDmg(zhong.getPos(), '水枪攻击！');
  await sleep(700);
  zhong.rot = 0; zhong.alpha = 1;
  await actText('钟品亮脸上像下了雨一样，惊叫时还喝了一嘴……他脚下一滑，摔了个仰八叉！');
  place('chumengyao', 74, 8, 'down');
  place('chenyushu', 75, 8, 'down');
  playDialogue(TALK_C5_TOILET, () => { UI.setNextBtn('', false); startChapter6(); });
}
const TALK_C5_TOILET = [
  { who: 'chumengyao', text: '（捂着眼跑开）色狼！我不行了，我要崩溃了！完了，我完了，我不纯洁了。' },
  { who: 'chenyushu', text: '（好奇地又看了两眼）瑶瑶姐，人家那是男厕所好吧？是我们去偷看的耶！' },
  { who: 'linYi', text: '（心理）我靠，这两个小妞没事儿跑男厕所来干什么？偷看自己上厕所还尖叫，一点儿偷窥的素质都没有。' , tht: true},
  { who: 'zhongpinliang', text: '（躺在地上呻吟）你们两个干鸡毛呢，赶紧过来给我扶起来啊！' }
];
/* 第六章 · 第25-28章：康晓波 / 平民校花 / 陈宇明 */
async function startChapter6() {
  await actText('中午，食堂。一个戴眼镜的男生主动和林逸搭话。');
  place('linYi', 70, 15, 'right');
  place('kangxiaobo', 72, 15, 'left');
  camera.follow(entities.get('linYi'));
  playDialogue(TALK_C6, () => { UI.setNextBtn('', false); startChapter7(); });
}
const TALK_C6 = [
  { who: 'kangxiaobo', text: '嗨，哥们，中午在哪里吃饭？认识一下吧，我叫康晓波。' },
  { who: 'linYi', text: '林逸，很高兴认识你。' },
  { who: 'kangxiaobo', text: '哥们，你原来是哪个学校的？' },
  { who: 'linYi', text: '我是大山里出来的，算是没怎么正式上过学吧！' },
  { who: 'kangxiaobo', text: '啊！那你的成绩一定很好了！……我和你说，咱们学校真正算得上极品的，就那么几个！' },
  { who: 'kangxiaobo', text: '楚梦瑶和陈雨舒就不说了，那是两位高高在上的公主。要说和咱们距离近的，是高三九班的唐韵——平民校花！' },
  { who: 'kangxiaobo', text: '还有啊，陈雨舒的背景那可是相当强悍——她爷爷是军中的一位元老，哥哥是部队的少校。以前有个男生敢欺负她，被她哥哥打得住了半年医院！' },
  { who: 'kangxiaobo', text: '钟品亮家里也牛逼，他父亲钟三国是凯蒂大酒店的老板，本市的娱乐产业都是他家的。' },
  { who: 'linYi', text: '（心理）原来如此……这学校的门道，还挺多的。' , tht: true}
];
/* 第七章 · 第29-32章：天台大战 */
async function startChapter7() {
  await actText('下午自习课，钟品亮再次找上门来——"是男人的话，就跟我来！"');
  await actText('林逸和康晓波一起，跟着钟品亮上了学校顶楼天台。');
  place('linYi', 72, 4, 'right');
  place('kangxiaobo', 71, 4, 'right');
  place('zhongpinliang', 76, 4, 'left');
  camera.follow(entities.get('linYi'));
  playDialogue(TALK_C7, () => { UI.setNextBtn('', false); ch7_rooftopFight(); });
}
const TALK_C7 = [
  { who: 'zhongpinliang', text: '（叼着烟）他妈的，不是能耐么？现在再把JJ拿出来呀？再浇我呀？' },
  { who: 'linYi', text: '如果你是因为昨天的事情找我麻烦，那好吧，我承认是我的错。' },
  { who: 'zhongpinliang', text: '现在知道认错了？不过，晚了！小福，给他来点儿颜色看看！' },
  { who: 'kangxiaobo', text: '林逸，小心！' }
];
/* 天台大战（第30-31章） */
async function ch7_rooftopFight() {
  await actText('高小福抡着凳子腿砸来，被林逸一把抓住！');
  await actText('张乃炮举起拖布杆朝康晓波砸去——林逸回手一凳子腿，正中张乃炮前额，鲜血直流！');
  await actText('钟品亮疯了，掏出一把明晃晃的匕首刺来！');
  await actText('林逸一把抓住他的手腕，用力一带——匕首"啪嗒"掉在地上！');
  await actText('林逸揪住钟品亮的头发，将他拎到天台边缘，半个身子推出天台外！');
  const zhong = entities.get('zhongpinliang');
  zhong.x = 76 * TILE + TILE / 2; zhong.y = 2 * TILE + TILE;
  floatDmg(zhong.getPos(), '悬空！');
  await sleep(800);
  playDialogue(TALK_C7_END, () => { UI.setNextBtn('', false); startChapter8(); });
}
const TALK_C7_END = [
  { who: 'zhongpinliang', text: '啊——林逸，我错了，放了我吧，别把我扔下去，我错了，我真错了——' },
  { who: 'linYi', text: '昨天我踢了你一脚，我承认我不对。' },
  { who: 'zhongpinliang', text: '林哥，你踢的对，是我错，你以后想踢的话随便踢……（双腿之间涌起一道暖流，他尿裤子了）' },
  { who: 'linYi', text: '希望你记住今天说的话。（猛地一拉，将他丢回天台）' },
  { who: 'kangxiaobo', text: '我靠，林逸，你也太猛了吧？！我康晓波决定了，以后就跟着你混了，你以后就是我的老大了！' },
  { who: 'chenyushu', text: '（天台门口）瑶瑶姐，你看箭牌哥很叼啊！' },
  { who: 'chumengyao', text: '（心理）如果说昨天是偷袭，今天在厕所里是耍无赖，那么现在……这无疑只能是真本事了。' , tht: true}
];
/* 第八章 · 第33-38章：银行劫案 */
async function startChapter8() {
  unlockRegion('bank');
  await actText('第二天放学，楚梦瑶和陈雨舒去银行办卡，林逸跟着。');
  await actText('刚踏进银行，林逸脖子上的玉佩忽然微微发热——每次出现大事之前，它总会有反应！');
  place('linYi', 33, -2, 'up');
  place('chumengyao', 32, -2, 'down');
  place('chenyushu', 34, -2, 'down');
  camera.follow(entities.get('linYi'));
  playDialogue(TALK_C8, () => { UI.setNextBtn('', false); ch8_robbery(); });
}
const TALK_C8 = [
  { who: 'linYi', text: '（心理）玉佩有反应！每次都准——快走！' , tht: true},
  { who: 'linYi', text: '（一把拉住两人）赶快离开这里，没有时间解释了！' },
  { who: 'chumengyao', text: '你……你做什么？你占小舒的便宜？' },
  { who: 'linYi', text: '我……哎，没时间解释那么多了，你们赶紧跟我离开这里！' },
  { who: 'chenyushu', text: '瑶瑶，我们先跟他出去再说！（林逸脸上没有邪淫的表情，取而代之的是焦急）' },
  { who: 'linYi', text: '（心理）来不及了！' , tht: true}
];
/* 银行劫案演出（第34-38章） */
async function ch8_robbery() {
  await actText('砰！一声凌厉的枪响！几个穿黑色风衣的蒙面男人冲进银行——');
  await actText('不许动，谁动就打死谁！秃头劫匪举枪喝道。');
  await actText('劫匪砸碎柜台玻璃，逼着职员装钱。一个职员动作慢了，被一枪打中手臂！');
  await actText('警察赶到，将银行团团围住。秃头在人群中扫视，目光落在楚梦瑶身上——');
  await actText('你！站起来！');
  place('chumengyao', 32, -2, 'up');
  playDialogue(TALK_C8_ROB, () => { UI.setNextBtn('', false); ch8_shield(); });
}
const TALK_C8_ROB = [
  { who: 'chumengyao', text: '（咬着牙慢慢站起来，强忍着不哭）' },
  { who: 'linYi', text: '（一双大手按在她肩膀上，将她压了回去）我做你的人质吧，欺负一个小女孩儿算什么能耐。' },
  { who: 'chumengyao', text: '（心理）他……他居然在这个时候，替自己站了起来？难道他不怕死么？一瞬间，楚梦瑶似乎觉得林逸不再那么可恶了……' , tht: true},
  { who: 'tutou', text: '我草！傻逼是谁啊你？我叫你了么？不想死就一边呆着去！' },
  { who: 'linYi', text: '你不就是需要个人质么？谁不一样？放心吧，我会配合你的！' }
];
/* 挡枪（第35章） */
async function ch8_shield() {
  await actText('秃头提枪就朝林逸射去！');
  await actText('以林逸的修为，微微一侧身就能躲过子弹——可他身后站着一个女孩子！');
  await actText('林逸咬了咬牙，又将身子转了过来，迎上了那枚子弹！');
  const lin = entities.get('linYi');
  floatDmg(lin.getPos(), '砰！中弹');
  lin.rot = 0.3; lin.alpha = 0.7;
  await sleep(800);
  lin.rot = 0; lin.alpha = 1;
  playDialogue(TALK_C8_SHIELD, () => { UI.setNextBtn('', false); ch8_car(); });
}
const TALK_C8_SHIELD = [
  { who: 'chumengyao', text: '啊！（捂嘴）林逸居然挨了一枪！……他完全可以躲过去的，却因为怕伤及后面的那个女孩子，才强挨了一枪！' },
  { who: 'tutou', text: '妈了个逼的，真有不怕死的！既然你愿意当人质，就一起好了！马六，你看着这小子！' },
  { who: 'tutou', text: '小妞，你给我站起来！（再次用枪指向楚梦瑶）' },
  { who: 'linYi', text: '（心理）这秃头怎么盯上楚梦瑶不放了……难道，这些人根本就是有预谋的，冲着楚梦瑶来的？！' , tht: true}
];
/* 车内夺枪（第37-38章） */
async function ch8_car() {
  await actText('劫匪押着两人上了那辆黑色现代商务车，扬长而去。车牌：松A74110——套牌！');
  await actText('车上，秃头得意洋洋。林逸却悄悄从马六身上顺走了一把枪……');
  await actText('林逸的手上忽然多了一把枪，瞬间顶在了秃头的太阳穴上！');
  playDialogue(TALK_C8_CAR, () => { UI.setNextBtn('', false); ch8_escape(); });
}
const TALK_C8_CAR = [
  { who: 'tutou', text: '你……你……你的绳子怎么解开的？' },
  { who: 'linYi', text: '哦，我小时候比较笨，玩翻花绳的时候经常弄成死结，把自己的双手捆在一起，时间长了，自己就能解开了。' },
  { who: 'tutou', text: '那你怎么有枪？' },
  { who: 'linYi', text: '从那个马六身上顺来的。' },
  { who: 'linYi', text: '行了，都不要乱动。停车吧。' },
  { who: 'linYi', text: '（对楚梦瑶）你拿着这把枪，一会儿瞄准着他们的车轮子。' }
];
/* 脱险（第38章） */
async function ch8_escape() {
  await actText('劫匪停下车，林逸和楚梦瑶安全下车。现代商务车一溜烟开走了——');
  await actText('楚梦瑶呆呆地看着林逸，林逸又好气又好笑："看我做什么？还不赶紧给福伯打电话？"');
  place('linYi', 33, 0, 'down');
  place('chumengyao', 34, 0, 'down');
  camera.follow(entities.get('linYi'));
  playDialogue(TALK_C8_END, () => { UI.setNextBtn('', false); startChapter9(); });
}
const TALK_C8_END = [
  { who: 'chumengyao', text: '喂，你刚才怎么不把他们所有人的枪都收缴了，然后送他们去警局呢？' },
  { who: 'linYi', text: '那一车都是贪生怕死之辈，用枪要挟着他们的老大，他们不敢轻举妄动。可要是把枪都收缴了，他们知道要完蛋，肯定会最后一搏！' },
  { who: 'chumengyao', text: '哼！臭屁什么！你是我的跟班好不好？有你这么和主人说话的么？' },
  { who: 'linYi', text: '（心理）这女人啊，还真是不可理喻。' , tht: true},
  { who: 'lifu', text: '林先生，你没事吧？（看到血迹）' },
  { who: 'linYi', text: '大腿上中了一枪，没什么大碍吧！' },
  { who: 'lifu', text: '（心理）这都中了一枪了，还说没事儿，真是个爷们，纯爷们！' , tht: true}
];
/* 第九章 · 第39-42章：医院宋凌珊 */
async function startChapter9() {
  unlockRegion('hospital');
  await actText('医院。刑警队副队长宋凌珊来做笔录。');
  place('linYi', 53, -3, 'down');
  place('songlingshan', 51, -3, 'right');
  camera.follow(entities.get('linYi'));
  playDialogue(TALK_C9, () => { UI.setNextBtn('', false); ch9_hospital(); });
}
const TALK_C9 = [
  { who: 'songlingshan', text: '林先生是吧，麻烦您和我们回警局录一下口供。' },
  { who: 'linYi', text: '需不需要我脱裤子给你看一下？（指了指腿上的伤）' },
  { who: 'songlingshan', text: '嗄？（脸红）你——' },
  { who: 'linYi', text: '作为一个合格的警察，首先就要有敏锐的观察力。我的裤子上有大片的血迹，你都没有看到，我真不明白你这个队长是怎么当上的？是不是走了后门？' },
  { who: 'songlingshan', text: '你——！（气得咬牙切齿，却说不出反驳的话）' }
];
/* 取弹不用麻药 + 打飞机误会（第40-41章） */
async function ch9_hospital() {
  await actText('手术室里，主刀医生准备打麻药取子弹——"不必了。"林逸淡淡地说。');
  await actText('林逸全程一声没吭。医生敬佩不已："小伙子，你太了不起了！"');
  await actText('病房里，宋凌珊来换药，故意用力按林逸的伤口出气——');
  await actText('林逸"嘶……哦……"地叫了出来！');
  place('chenyushu', 54, -3, 'left');
  place('chumengyao', 55, -3, 'left');
  playDialogue(TALK_C9_END, () => { UI.setNextBtn('', false); startChapter10(); });
}
const TALK_C9_END = [
  { who: 'chenyushu', text: '（在门口看到宋凌珊的手在林逸大腿根上摸来摸去）呼……瑶瑶姐，他们在做什么呢？' },
  { who: 'chumengyao', text: '小舒，我们不能看了……再看就不纯洁了……他们在做一件很邪恶的事情……' },
  { who: 'chenyushu', text: '莫非，这就是传说中的打飞机？' },
  { who: 'songlingshan', text: '我……我没有……（百口莫辩）' },
  { who: 'chenyushu', text: '（出了病房，挥起拳头）瑶瑶，那个宋凌珊想要虎口夺食！林逸是你的挡箭牌啊，她给抢去了算怎么回事儿？' },
  { who: 'chumengyao', text: '那和我有什么关系！' }
];
/* 第十章 · 第43-46章：别墅心软 + 请假 */
async function startChapter10() {
  await actText('回到别墅。楚梦瑶叫住了林逸。');
  place('linYi', 70, -5, 'up');
  place('chumengyao', 68, -6, 'down');
  place('chenyushu', 72, -6, 'down');
  camera.follow(entities.get('linYi'));
  playDialogue(TALK_C10, () => { UI.setNextBtn('', false); startChapter11(); });
}
const TALK_C10 = [
  { who: 'chumengyao', text: '今天你救了我，我很感谢你，也会叫爹地多给你一些钱作为奖励，但是这并不代表我接受了你。爹地回来我会和他说，让他解雇你。' },
  { who: 'linYi', text: '放心吧，如果楚先生解雇了我，我不会赖在这里。' },
  { who: 'chumengyao', text: '（看着他没落的背影，心里堵得慌）难道自己错了么？……（心理）林逸说"梦瑶不喜欢我"的那一刻，自己多想大声喊：我喜欢你！' , tht: true},
  { who: 'chenyushu', text: '（第二天，神秘兮兮地）箭牌哥，告诉你个小秘密哦——瑶瑶姐姐说了，她没说不喜欢你。你下次可以和我们一起吃饭。' },
  { who: 'linYi', text: '这样啊，我知道了。谢谢你。不过下次我还是等你们吃完再吃吧。' },
  { who: 'chenyushu', text: '为什么？' },
  { who: 'linYi', text: '怕都吃掉了，你们不够吃。' },
  { who: 'linYi', text: '（心理）福伯说楚先生出差了——我腿伤还得去医院换药，就给教务主任王智峰打了个电话请假……' , tht: true}
];
/* 第十一章 · 第47-49章：关馨换药 */
async function startChapter11() {
  await actText('松山第一医院 · 外科处置室。林逸来换药。');
  place('linYi', 53, -4, 'down');
  place('guanxin', 52, -3, 'left');
  camera.follow(entities.get('linYi'));
  playDialogue(TALK_C11, () => { UI.setNextBtn('', false); startChapter12(); });
}
const TALK_C11 = [
  { who: 'guanxin', text: '（惊喜地抬起头）你……你没事了？' },
  { who: 'linYi', text: '什么我没事了？我还没换药呢？' },
  { who: 'guanxin', text: '你……你不认识我了？（哀怨地扁了扁嘴）昨天，在银行里……' },
  { who: 'linYi', text: '啊，原来是你！你就是昨天银行里我身后的那个女孩子？' },
  { who: 'guanxin', text: '谢谢你，昨天为了我挡了子弹！' },
  { who: 'linYi', text: '其实，昨天劫匪的枪本来要射的就是我，我不能因为自己躲了子弹就害了别人，所以你根本不用谢我什么。' },
  { who: 'guanxin', text: '我叫关馨。（准备药膏，脸红）快脱裤子呀？' },
  { who: 'linYi', text: '（心理）呃……昨天还没脱裤子，就和宋凌珊传出了绯闻，今天要是把裤子脱了，那不更要出事儿了？' , tht: true},
  { who: 'guanxin', text: '我是护士耶，你还有什么背着我的呢？乖哦，快把裤子脱掉……（换药时不小心碰到不该碰的地方，脸已红得像夕阳）' },
  { who: 'guanxin', text: '伤口愈合得真不错！三天以后，再来换药，直接来找我就好了！' }
];
/* 第十二章 · 第50章：篮球拍邹若明 */
async function startChapter12() {
  await actText('换完药回到学校，操场上几个不良学生正在打篮球。');
  place('linYi', 72, 16, 'down');
  place('zouruoming', 74, 15, 'left');
  camera.follow(entities.get('linYi'));
  playDialogue(TALK_C12, () => { UI.setNextBtn('', false); ch12_basketball(); });
}
const TALK_C12 = [
  { who: 'zouruoming', text: '（一个篮球滚到林逸脚边不远处）喂，小子，把篮球扔过来！' },
  { who: 'linYi', text: '（懒得理他，径直往前走）' },
  { who: 'zouruoming', text: '他妈的，小逼崽子，和你说话呢，没听见啊？三个数，赶紧把球给我扔过来，不然我他妈让你在这个学校呆不下去！' },
  { who: 'linYi', text: '（捡起篮球，转向邹若明）' },
  { who: 'zouruoming', text: '（摆好接球姿势，等着林逸把球抛过来）' }
];
/* 篮球演出（第50章） */
async function ch12_basketball() {
  await actText('林逸看着邹若明那骚包的样子，猛地抬起手——篮球急速飞出！');
  await actText('砰！篮球砸在邹若明手上，丝毫没有停止的意思——手腕直接脱臼！');
  await actText('篮球穿过双手，直接拍在邹若明脸上！鼻孔飞血，当场昏死过去！');
  const zou = entities.get('zouruoming');
  zou.rot = 1.2; zou.alpha = 0.5;
  floatDmg(zou.getPos(), 'KO！');
  await sleep(900);
  zou.rot = 0; zou.alpha = 1;
  playDialogue(TALK_C12_END, () => {
    UI.setNextBtn('', false);
    finishAll();
  });
}
const TALK_C12_END = [
  { who: 'zouruoming', text: '（躺在地上，不知死活）' },
  { who: 'linYi', text: '（拍了拍手上的灰尘，向教学楼走去）和我装犊子呢？这次算是轻的了。' },
  { who: 'chenyushu', text: '（远远看到）瑶瑶姐你看，箭牌哥连邹若明都打了！' },
  { who: 'zhongpinliang', text: '（远远看着，咽了口唾沫）这小子……今天请黑豹哥来，也不知道能不能收拾得了他……' }
];
/* 全部章节完 */
function finishAll() {
  setState(S.END);
  localStorage.setItem('xhs_all_done', '1');
  document.getElementById('btnNextChapter').style.display = 'none';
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
  startChapter2,
  getState: () => ({ state, dlgIdx, dlgActive, bubble: !!bubble, entities: [...entities.keys()] })
};

requestAnimationFrame(gameLoop);
