/* =====================================================
   像素开放地图系统（全自动，剧情驱动）
   - 俯视像素 tile 场景：山村 / 松山 / 火车车厢 / 出租车内 / 大厦门口
   - 像素小人：主角 + NPC（站定位置，可头顶气泡对话）
   - BFS 自动寻路：autoMoveTo 驱动剧情移动（走路动画）
   - 屋顶掀开：走近建筑屋顶渐隐
===================================================== */
import { Container, Sprite, Texture } from 'pixi.js';
import { buildMap, makeCharTextures, drawTaxiSprite, drawTrainSprite, TILE } from './pixel.js';
import { CHARACTERS } from './data.js';
import { tween } from './tween.js';

/* ================= 地图数据（字符画） ================= */
/* H=小屋  R=站台  B=大厦/楼体  T=树  ~=水  F=栅栏  L=路灯
   #=道路  =站台地面  S=触发点  C=触发点(出租车)  .=草地  ,=深草
   W=车窗/墙  s=座椅  k=仪表台  d=门口地面 */

export const VILLAGE_ROWS = [
  '..TTT.......TT........~~~~~.....',
  '..T.T.......TT........~~~~~.....',
  '..T.T......HHH........~~~~~.....',
  '...........H,H........~~~.......',
  '...........HdH........~~~.......',
  '..TTT........d..........~~......',
  '..T.T...........................',
  '..T.T...........................',
  '........TTT.......TT..........TT',
  '....TT..T.T.......T.T........T.T',
  '....T.T..T.T.......TT.........TT',
  '......T.....................F...',
  '..#..TTTT.....TTT.........F..F..',
  '..#..T..T.....T.T..........FF...',
  '..#...TT.......T..............F.',
  '..#.....................F..F....',
  '..#.....TTTTT.........F..F..F...',
  '..#.....T...T.........F..F......',
  '..#......T..T............F......',
  '..#......T..T.......RRRRR.......',
  '..##.......TT.......RRRRR..=S=..',
  '..##..............RRRRRRR.......',
  '..###....................TT.....',
  '..####...............TT...T.....',
  '.....................T....T.....'
];

export const SONGSHAN_ROWS = [
  'RRRRR........TTT.......TTTT.....',
  'RRRRR...TT...T.T......T....T....',
  'RRRRR...TT...T.T.......TTTT.....',
  'RRRRR............TTT............',
  'RRRRR...........T...T...........',
  '.....=...........T...T....TT....',
  '......=...................T.T...',
  '.......=...................T....',
  '..C....=...........TTTT.........',
  '..CC...=...........T..T.........',
  '.......=............TT..........',
  '................................',
  '...TT..........B....L...TTTT....',
  '...T.T........BBB....L...T..T...',
  '....T.........BBBB........T.....',
  '................................',
  '...L..........BB...........TT...',
  '...L..........BB..........T.T...',
  '...L.........BBBB...........T...',
  'TT...........BBBB......TTT......',
  'T.T..........BBBB......T.T......',
  'TT..............L.......T.......',
  '................L...............'
];

/* 火车行驶大地图（俯视：山村站台 → 铁轨 → 松山市） */
export const TRAIN_RIDE_ROWS = [
  'RRRRR......TTT...............BBBB.....',
  'RRRRR......T.T...............BBBB.....',
  'RRRRR......T.T..............BBBBB.....',
  'RRRRR......................BBBBB......',
  '=====.....................BBBBB.......',
  '......TTT..............TTT............',
  '......T.T..............T.T............',
  'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr',
  '.....................rrrrrrrrrrrrrrrrr',
  '.....................rrrrrrrrrrrrrrrrr',
  '..................========............',
  '..................RRRRRRR.............',
  '..................RRRRRRR.............',
  '..................RRRRRRR.............'
];

/* 火车行驶路径（tile 坐标，参考俯视火车 demo：可转弯） */
export const TRAIN_PATH = [
  { x: 4, y: 7 },
  { x: 24, y: 7 },
  { x: 31, y: 10 }
];

/* 出租车内（俯视：仪表台 + 前排 + 后排） */
export const TAXI_ROWS = [
  'WWWWWWWWWW',
  'kkkkkkkkkk',
  'd.........',
  'd.........',
  'd.........',
  'd.........',
  'd.........',
  'd.........'
];

/* 大厦门口（俯视：楼体 + 大门 + 门前广场） */
export const GROUP_ROWS = [
  'BBBBBBBBBBBB',
  'BBBBBBBBBBBB',
  'dddddddddddd',
  '............',
  '............',
  '............',
  '............',
  '............',
  '............',
  '............'
];

/* 建筑元数据（tile 坐标） */
const META_VILLAGE = {
  houses: [{ x: 11, y: 2 }],
  station: { x: 23, y: 19 }
};
const META_SONGSHAN = {
  station: { x: 0, y: 0 },
  tower: { x: 13, y: 12 },
  taxi: { x: 1, y: 8 }
};

/* 段 → 场景 + 角色站位（cast: [{id, x, y, dir}] tile 坐标） */
export const SCENES = {
  village: {
    rows: VILLAGE_ROWS, meta: META_VILLAGE, name: '山村',
    cast: [
      { id: 'linYi', x: 7, y: 8, dir: 'right' },
      { id: 'linOld', x: 12, y: 6, dir: 'down' }
    ]
  },
  songshan: {
    rows: SONGSHAN_ROWS, meta: META_SONGSHAN, name: '松山市火车站',
    cast: [
      { id: 'linYi', x: 1, y: 7, dir: 'right' }
    ]
  },
  train: {
    rows: TRAIN_RIDE_ROWS, meta: null, name: '北上列车 · 行驶中',
    train: true,
    cast: [
      { id: 'linYi', x: 1, y: 8, dir: 'right' },
      { id: 'mazi', x: 1, y: 8, dir: 'right' },
      { id: 'pingtou', x: 1, y: 8, dir: 'right' },
      { id: 'yanjing', x: 1, y: 8, dir: 'right' }
    ]
  },
  taxi: {
    rows: TAXI_ROWS, meta: null, name: '出租车内',
    cast: [
      { id: 'linYi', x: 4, y: 5, dir: 'up' },
      { id: 'driver', x: 1, y: 2, dir: 'up' }
    ]
  },
  group: {
    rows: GROUP_ROWS, meta: null, name: '鹏展大厦 · 门口',
    cast: [
      { id: 'linYi', x: 5, y: 8, dir: 'up' },
      { id: 'baoanA', x: 3, y: 4, dir: 'down' },
      { id: 'baoanB', x: 8, y: 4, dir: 'down' }
    ]
  }
};

/* 方向 → 纹理键（left/right 共用 side，镜像区分朝向） */
function dirKey(d) {
  return (d === 'left' || d === 'right') ? 'side' : (d || 'down');
}

/* ================= 像素世界 ================= */
export class PixelWorld {
  constructor(container, app) {
    this.container = container;
    this.app = app;
    this.map = null;
    this.player = null;
    this.textures = null;
    this.npcs = new Map();       // id -> {sprite, tex, x, y, dir}
    this.dir = 'down';
    this.moving = false;
    this.animT = 0;
    this.active = false;
    this.roofAlpha = 1;
    this.speed = 170;
    this.scale = 2.2;
    this.taxi = null;
    this._move = null;           // 自动移动状态
    this._moveTimer = null;
  }

  /* ---- 加载场景（字符画 + 角色站位） ---- */
  loadScene(rows, meta, cast) {
    this.container.removeChildren();
    this.player = null;
    this.textures = {};
    this.npcs = new Map();
    this._meta = meta || {};
    this.map = buildMap(rows, meta || {});
    const s = this.scale;

    this.ground = new Sprite(this.map.ground);
    this.object = new Sprite(this.map.object);
    this.roof = new Sprite(this.map.roof);
    this.roof.alpha = 1;
    [this.ground, this.object, this.roof].forEach(sp => { sp.scale.set(s); });
    this.container.addChild(this.ground);

    if (this._meta.taxi) {
      this.taxi = new Sprite(Texture.from(drawTaxiSprite()));
      this.taxi.scale.set(s * 1.1);
      this.taxi.position.set(this._meta.taxi.x * TILE * s, this._meta.taxi.y * TILE * s);
      this.container.addChild(this.taxi);
    }
    this.container.addChild(this.object, this.roof);

    /* 角色：主角 + NPC */
    (cast || []).forEach(ch => {
      const cfg = CHARACTERS[ch.id];
      if (!cfg) return;
      const tex = makeCharTextures(cfg);
      const dk = dirKey(ch.dir);
      const spr = new Sprite(tex[dk][0]);
      spr.anchor.set(0.5, 0.82);
      spr.scale.set(s);
      spr.position.set((ch.x + 0.5) * TILE * s, (ch.y + 1) * TILE * s);
      spr.scale.x = (ch.dir === 'left' ? -1 : 1) * s;
      this.container.addChild(spr);
      const obj = { id: ch.id, sprite: spr, tex, x: (ch.x + 0.5) * TILE, y: (ch.y + 1) * TILE, dir: ch.dir, animT: 0 };
      if (ch.id === 'linYi') {
        this.player = obj;
        this.textures = tex;
        this.px = obj.x; this.py = obj.y;
        this.dir = ch.dir || 'down';
      } else {
        this.npcs.set(ch.id, obj);
      }
    });
    this.animT = 0;
    this.moving = false;
    this.roofAlpha = 1;
    this._move = null;
    this.active = true;
  }

  /* ---- 角色像素世界坐标（气泡定位，含火车乘客） ---- */
  getCharPos(id) {
    if (this.train && this.train.passengers.has(id)) {
      const spr = this.train.passengers.get(id).sprite;
      const gp = spr.getGlobalPosition();
      return { x: gp.x, y: gp.y };
    }
    if (id === 'linYi' && this.player) return { x: this.px * this.scale, y: this.py * this.scale };
    const n = this.npcs.get(id);
    if (n) return { x: n.x * this.scale, y: n.y * this.scale };
    return null;
  }

  /* =====================================================
     火车行驶（俯视，参考轨道移动 demo）
  ===================================================== */
  loadTrainScene(rows, meta, path, passengerIds, trainScale) {
    this.loadScene(rows, meta, []);
    /* 火车容器 */
    const tc = new Container();
    this.container.addChild(tc);
    const sprite = new Sprite(Texture.from(drawTrainSprite()));
    sprite.anchor.set(0.5, 0.5);
    sprite.scale.set(trainScale || 2.4);
    tc.addChild(sprite);

    /* 乘客：小人站在车顶（比火车小），随火车移动 */
    const passengers = new Map();
    const offsets = [-11, -4, 4, 11];   // 车顶横向站位（局部 px）
    passengerIds.forEach((id, i) => {
      const cfg = CHARACTERS[id];
      if (!cfg) return;
      const tex = makeCharTextures(cfg);
      const spr = new Sprite(tex.side[0]);
      spr.anchor.set(0.5, 0.82);
      spr.scale.set(this.scale * 0.9);
      spr.x = offsets[i] * (trainScale || 2.4);
      spr.y = -2;
      tc.addChild(spr);
      passengers.set(id, { sprite: spr, tex, dir: 'right' });
    });

    this.train = {
      container: tc, sprite, path: path.map(p => ({ x: (p.x + 0.5) * TILE * this.scale, y: (p.y + 1) * TILE * this.scale })),
      pointIdx: 1, speed: 40, dir: 'right', paused: false, passengers
    };
    const p0 = this.train.path[0];
    tc.position.set(p0.x, p0.y);
    this._trainMoved = false;
  }

  /* 每帧推进火车（参考 demo：沿路径点移动 + 朝向旋转） */
  updateTrain(dtSec) {
    const tr = this.train;
    if (!tr || tr.paused) return;
    const target = tr.path[tr.pointIdx];
    const dx = target.x - tr.container.x;
    const dy = target.y - tr.container.y;
    const dist = Math.hypot(dx, dy);
    if (dist < tr.speed * dtSec) {
      tr.container.position.set(target.x, target.y);
      tr.pointIdx++;
      if (tr.pointIdx >= tr.path.length) {
        tr.paused = true;                 // 到站
        tr.arrived = true;
      }
    } else {
      tr.container.x += (dx / dist) * tr.speed * dtSec;
      tr.container.y += (dy / dist) * tr.speed * dtSec;
      if (Math.abs(dx) > Math.abs(dy)) tr.dir = dx > 0 ? 'right' : 'left';
      else tr.dir = dy > 0 ? 'down' : 'up';
    }
    /* 车体朝向：横向 0°，纵向 90° */
    tr.container.rotation = (tr.dir === 'up' || tr.dir === 'down') ? Math.PI / 2 : 0;
    this._trainMoved = true;
  }

  pauseTrain(on) { if (this.train) this.train.paused = !!on; }
  trainArrived() { return !!(this.train && this.train.arrived); }
  getTrainPos() {
    if (!this.train) return null;
    const gp = this.train.container.getGlobalPosition();
    return { x: gp.x, y: gp.y };
  }

  /* 屏幕坐标 NPC（战斗用：黑曼巴出现在火车上） */
  addNpcScreen(id, sx, sy, dir) {
    const cfg = CHARACTERS[id];
    if (!cfg) return null;
    const tex = makeCharTextures(cfg);
    const spr = new Sprite(tex[dirKey(dir)][0]);
    spr.anchor.set(0.5, 0.82);
    spr.scale.set(this.scale);
    spr.position.set(sx, sy);
    this.container.addChild(spr);
    const obj = { id, sprite: spr, tex, x: sx / this.scale, y: sy / this.scale, dir: dir || 'down', animT: 0 };
    this.npcs.set(id, obj);
    return obj;
  }

  /* =====================================================
     自动寻路移动（BFS）
  ===================================================== */
  findPath(sx, sy, tx, ty) {
    const w = this.map.w, h = this.map.h;
    const walk = this.map.walk;
    if (tx < 0 || ty < 0 || tx >= w || ty >= h || !walk[ty][tx]) return null;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const prev = new Map();
    const q = [[sx, sy]];
    prev.set(sx + ',' + sy, null);
    while (q.length) {
      const [cx, cy] = q.shift();
      if (cx === tx && cy === ty) break;
      for (const [dx, dy] of dirs) {
        const nx = cx + dx, ny = cy + dy;
        const key = nx + ',' + ny;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (!walk[ny][nx] || prev.has(key)) continue;
        prev.set(key, [cx, cy]);
        q.push([nx, ny]);
      }
    }
    if (!prev.has(tx + ',' + ty)) return null;
    /* 回溯路径 */
    const path = [];
    let cur = [tx, ty];
    while (cur) {
      path.push(cur);
      cur = prev.get(cur[0] + ',' + cur[1]);
    }
    return path.reverse();
  }

  /* 自动移动到 tile 坐标（返回 promise，完成后回调） */
  autoMoveTo(tx, ty, opts = {}) {
    const s = this.scale;
    const fromTx = Math.floor(this.px / TILE);
    const fromTy = Math.floor(this.py / TILE);
    const path = this.findPath(fromTx, fromTy, tx, ty);
    if (!path) {
      console.warn('寻路失败:', fromTx, fromTy, '->', tx, ty);
      if (opts.onArrive) opts.onArrive();
      return Promise.resolve();
    }
    /* 逐格移动：按像素平滑走 */
    const pts = path.map(([x, y]) => ({ x: (x + 0.5) * TILE * s, y: (y + 1) * TILE * s }));
    return new Promise(res => {
      let i = 0;
      const stepDur = TILE * s / this.speed;   // 每格秒数
      this._move = {
        pts, i, t: 0, stepDur,
        onDone: () => { this._move = null; this.moving = false; this.animT = 0; if (opts.onArrive) opts.onArrive(); res(); }
      };
      /* 兜底：真实时间超时强制完成 */
      this._moveTimer = setTimeout(() => {
        if (this._move) {
          const pts = this._move.pts;
          const last = pts[pts.length - 1];
          this.px = last.x / this.scale; this.py = last.y / this.scale;
          const cb = this._move.onDone;
          this._move = null;
          cb();
        }
      }, pts.length * stepDur * 1000 + 2500);
    });
  }

  /* ticker 推进自动移动 */
  updateMove(dtSec) {
    if (!this.player) return;
    const mv = this._move;
    if (!mv) return;
    mv.t += dtSec;
    if (mv.t >= mv.stepDur) {
      mv.t -= mv.stepDur;
      mv.i++;
      if (mv.i >= mv.pts.length) {
        const last = mv.pts[mv.pts.length - 1];
        this.px = last.x / this.scale;
        this.py = last.y / this.scale;
        clearTimeout(this._moveTimer);
        this._moveTimer = null;
        const cb = mv.onDone;
        this._move = null;
        this.moving = false;
        this.syncSprite();
        cb();
        return;
      }
    }
    /* 当前段插值 */
    const p0 = mv.pts[Math.min(mv.i, mv.pts.length - 1)];
    const p1 = mv.pts[Math.min(mv.i + 1, mv.pts.length - 1)];
    const t = mv.t / mv.stepDur;
    this.px = (p0.x + (p1.x - p0.x) * t) / this.scale;
    this.py = (p0.y + (p1.y - p0.y) * t) / this.scale;
    const dx = p1.x - p0.x, dy = p1.y - p0.y;
    if (Math.abs(dx) > Math.abs(dy)) this.dir = dx < 0 ? 'left' : 'right';
    else this.dir = dy < 0 ? 'up' : 'down';
    this.moving = true;
    this.animT += dtSec;
    this.syncSprite();
  }

  /* ---- 每帧 ---- */
  update(dtSec) {
    if (!this.active) return;
    this.updateMove(dtSec);
    this.updateTrain(dtSec);
    /* NPC 待机微动（呼吸） */
    this.npcs.forEach(n => { n.animT += dtSec; });
    this.updateRoof();
  }

  /* ---- 角色帧同步 ---- */
  syncSprite() {
    if (!this.player) return;
    const key = dirKey(this.dir);
    const frames = this.textures[key];
    if (!frames) return;
    const frame = this.moving ? (Math.floor(this.animT * 7) % 4) : 0;
    this.player.sprite.texture = frames[frame];
    this.player.sprite.scale.x = (this.dir === 'left' ? -1 : 1) * this.scale;
    this.player.sprite.position.set(this.px * this.scale, this.py * this.scale);
  }

  /* ---- 屋顶掀开 ---- */
  updateRoof() {
    const s = this.scale;
    const tx = Math.floor(this.px / TILE);
    const ty = Math.floor(this.py / TILE);
    const roofs = this.roofAreas();
    const inside = roofs.some(r => tx >= r.x && tx <= r.x + r.w - 1 && ty >= r.y && ty <= r.y + r.h - 1);
    const target = inside ? 0.10 : 1;
    this.roofAlpha += (target - this.roofAlpha) * 0.15;
    this.roof.alpha = this.roofAlpha;
  }

  roofAreas() {
    const meta = this._meta || {};
    const areas = [];
    (meta.houses || []).forEach(hh => areas.push({ x: hh.x - 1, y: hh.y - 1, w: 5, h: 5 }));
    if (meta.station) areas.push({ x: meta.station.x - 1, y: meta.station.y - 1, w: 5, h: 4 });
    if (meta.tower) areas.push({ x: meta.tower.x - 1, y: meta.tower.y - 3, w: 5, h: 7 });
    return areas;
  }

  /* ---- 触发 tile 查找（自动移动终点用） ---- */
  findTrigger(type) {
    return this.map.triggers.find(t => t.type === type) || null;
  }

  /* =====================================================
     战斗辅助：动态加入/移除 NPC、角色位移/抖动/倒地
  ===================================================== */
  addNpc(id, x, y, dir) {
    if (this.npcs.has(id)) return this.npcs.get(id);
    const cfg = CHARACTERS[id];
    if (!cfg) return null;
    const tex = makeCharTextures(cfg);
    const spr = new Sprite(tex[dirKey(dir)][0]);
    spr.anchor.set(0.5, 0.82);
    spr.scale.set(this.scale);
    const obj = { id, sprite: spr, tex, x: (x + 0.5) * TILE, y: (y + 1) * TILE, dir, animT: 0 };
    this.syncNpcSprite(obj);
    this.container.addChild(spr);
    this.npcs.set(id, obj);
    return obj;
  }
  removeNpc(id) {
    const n = this.npcs.get(id);
    if (n) { this.container.removeChild(n.sprite); this.npcs.delete(id); }
  }
  syncNpcSprite(n) {
    const key = dirKey(n.dir);
    n.sprite.texture = n.tex[key][0];
    n.sprite.scale.x = (n.dir === 'left' ? -1 : 1) * this.scale;
    n.sprite.position.set(n.x * this.scale, n.y * this.scale);
  }
  /* 角色对象（含火车乘客） */
  getCharObj(id) {
    if (this.train && this.train.passengers.has(id)) return this.train.passengers.get(id);
    if (id === 'linYi') return this.player;
    return this.npcs.get(id) || null;
  }
  /* 角色屏幕坐标 */
  charScreenPos(id) {
    const p = this.getCharPos(id);
    return p || null;
  }
  /* 移动角色到屏幕坐标（tween，用于攻击冲撞；火车乘客自动转局部坐标） */
  async moveCharTo(id, sx, sy, dur) {
    const n = this.getCharObj(id);
    if (!n) return;
    let tx = sx, ty = sy;
    if (this.train && this.train.passengers.has(id)) {
      const lp = this.train.container.toLocal({ x: sx, y: sy });
      tx = lp.x; ty = lp.y;
    }
    await new Promise(res => {
      tween(n.sprite.position, { x: tx, y: ty }, dur, { ease: 'easeOut', onDone: res });
    });
  }
  /* 角色抖动 */
  shakeChar(id, amp = 9) {
    const n = this.getCharObj(id);
    if (!n) return;
    const x0 = n.sprite.x;
    tween(n.sprite, { x: x0 - amp }, 55, { ease: 'easeOut', onDone: () =>
      tween(n.sprite, { x: x0 + amp * 0.7 }, 55, { onDone: () =>
        tween(n.sprite, { x: x0 - amp * 0.4 }, 55, { onDone: () =>
          tween(n.sprite, { x: x0 }, 90) }) }) });
  }
  /* 角色倒地（旋转+淡出） */
  fallChar(id, opts = {}) {
    const n = this.getCharObj(id);
    if (!n) return;
    tween(n.sprite, { rotation: 1.35, alpha: 0.55 }, 600, { ease: 'easeOutBack' });
    if (opts.onDone) setTimeout(opts.onDone, 650);
  }
  reviveChar(id) {
    const n = this.getCharObj(id);
    if (!n) return;
    tween(n.sprite, { rotation: 0, alpha: 1 }, 450, { ease: 'easeOutBack' });
  }

  hide() {
    this.active = false;
    this._move = null;
    clearTimeout(this._moveTimer);
    this.container.removeChildren();
    this.player = null;
    this.npcs.clear();
    this.train = null;
  }
}

const MAPS = { village: VILLAGE_ROWS, songshan: SONGSHAN_ROWS };
export { MAPS };
