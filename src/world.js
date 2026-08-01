/* =====================================================
   像素开放地图系统：自由行走（WASD/方向键/点击移动）
   - 单张大地图（tile 字符画）+ 屋顶掀开（走近建筑屋顶渐隐）
   - 像素小精灵主角（四向行走动画）
   - 触发点：站台 → 火车段；出租车点 → 出租车段
===================================================== */
import { Container, Sprite, Texture } from 'pixi.js';
import { buildMap, makeCharTextures, drawTaxiSprite, TILE } from './pixel.js';
import { CHARACTERS } from './data.js';

/* ================= 地图数据（字符画） ================= */
/* H=小屋  R=站台  B=大厦  T=树  ~=水  F=栅栏  L=路灯
   #=道路  =站台地面  S=触发点(站台)  C=触发点(出租车)  .=草地  ,=深草 */

export const VILLAGE_ROWS = [
  '..TTT.......TT........~~~~~.....',
  '..T.T.......TT........~~~~~.....',
  '..T.T......HHHHHHH....~~~~~.....',
  '...........HH.....HH...~~~......',
  '..........HH...TT...HH..~~~.....',
  '..TTT.....HH..,..,...HH..~~.....',
  '..T.T....HHHHHHHHHHHH...~~......',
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

/* 建筑元数据（tile 坐标） */
const META_VILLAGE = {
  houses: [{ x: 9, y: 2 }],
  station: { x: 23, y: 19 }
};
const META_SONGSHAN = {
  station: { x: 0, y: 0 },
  tower: { x: 13, y: 12 },
  taxi: { x: 1, y: 8 }
};

/* ================= 像素世界 ================= */
export class PixelWorld {
  constructor(container, app) {
    this.container = container;
    this.app = app;
    this.map = null;
    this.player = null;
    this.textures = null;
    this.dir = 'down';
    this.moving = false;
    this.animT = 0;
    this.keys = new Set();
    this.tapTarget = null;
    this.onTrigger = null;
    this.active = false;
    this.lastTriggerKey = '';
    this.roofAlpha = 1;
    this.speed = 150;
    this.scale = 2.2;
    this.taxi = null;
  }

  /* ---- 加载地图 ---- */
  loadMap(rows, meta, spawn) {
    this.container.removeChildren();
    this._meta = meta;
    this.map = buildMap(rows, meta);
    const s = this.scale;

    this.ground = new Sprite(this.map.ground);
    this.object = new Sprite(this.map.object);
    this.roof = new Sprite(this.map.roof);
    this.roof.alpha = 1;
    [this.ground, this.object, this.roof].forEach(sp => { sp.scale.set(s); });
    this.container.addChild(this.ground);

    /* 出租车（松山地图） */
    if (meta.taxi) {
      this.taxi = new Sprite(Texture.from(drawTaxiSprite()));
      this.taxi.scale.set(s * 1.1);
      this.taxi.position.set(meta.taxi.x * TILE * s, meta.taxi.y * TILE * s);
      this.container.addChild(this.taxi);
    }
    this.container.addChild(this.object, this.roof);

    /* 玩家 */
    this.textures = makeCharTextures(CHARACTERS.linYi);
    this.player = new Sprite(this.textures.down[0]);
    this.player.anchor.set(0.5, 0.82);
    this.player.scale.set(s);
    this.container.addChild(this.player);

    /* 出生点 */
    this.px = (spawn.x + 0.5) * TILE;
    this.py = (spawn.y + 1) * TILE;
    this.dir = 'down';
    this.animT = 0;
    this.moving = false;
    this.tapTarget = null;
    this.lastTriggerKey = '';
    this.roofAlpha = 1;
    this.syncSprite();
    this.active = true;
  }

  /* ---- 键盘 ---- */
  keyDown(k) { this.keys.add(k); }
  keyUp(k) { this.keys.delete(k); }
  tap(x, y) { this.tapTarget = { x, y }; }

  /* ---- 每帧 ---- */
  update(dtSec) {
    if (!this.active || !this.player) return;
    const s = this.scale;

    let dx = 0, dy = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('a')) dx -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('d')) dx += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('w')) dy -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('s')) dy += 1;

    /* 点击目标移动 */
    if (!dx && !dy && this.tapTarget) {
      const tx = this.tapTarget.x - this.px;
      const ty = this.tapTarget.y - this.py;
      const dist = Math.hypot(tx, ty);
      if (dist > 6) { dx = tx / dist; dy = ty / dist; }
      else this.tapTarget = null;
    }

    if (dx || dy) {
      const len = Math.hypot(dx, dy);
      dx /= len; dy /= len;
      if (Math.abs(dx) > Math.abs(dy)) this.dir = dx < 0 ? 'left' : 'right';
      else this.dir = dy < 0 ? 'up' : 'down';
      this.moving = true;
      this.moveStep(dx, dy, this.speed * dtSec, s);
      this.animT += dtSec;
    } else {
      this.moving = false;
      this.animT = 0;
    }
    this.syncSprite();
    this.updateRoof();
    this.checkTrigger();
  }

  /* ---- 碰撞移动 ---- */
  moveStep(dx, dy, step, s) {
    /* 先 X 轴 */
    let nx = this.px + dx * step;
    let ny = this.py;
    if (this.canStand(nx, ny, s)) this.px = nx;
    /* 再 Y 轴 */
    nx = this.px;
    ny = this.py + dy * step;
    if (this.canStand(nx, ny, s)) this.py = ny;
    /* 边界 */
    const W = this.map.w * TILE * s, H = this.map.h * TILE * s;
    this.px = Math.max(TILE * s / 2, Math.min(W - TILE * s / 2, this.px));
    this.py = Math.max(TILE * s, Math.min(H - TILE * s * 0.3, this.py));
  }

  canStand(px, py, s) {
    const tx = Math.floor(px / (TILE * s));
    const ty = Math.floor((py + 1) / (TILE * s));
    if (tx < 0 || ty < 0 || tx >= this.map.w || ty >= this.map.h) return false;
    return this.map.walk[ty][tx];
  }

  /* ---- 角色帧同步 ---- */
  syncSprite() {
    if (!this.player) return;
    const key = this.dir === 'left' ? 'side' : this.dir;
    const frames = this.textures[key];
    const frame = this.moving ? (Math.floor(this.animT * 7) % 4) : 0;
    this.player.texture = frames[frame];
    this.player.scale.x = (this.dir === 'left' ? -1 : 1) * this.scale;
    this.player.position.set(this.px, this.py);
  }

  /* ---- 屋顶掀开 ---- */
  updateRoof() {
    const s = this.scale;
    const tx = Math.floor(this.px / (TILE * s));
    const ty = Math.floor(this.py / (TILE * s));
    const roofs = this.roofAreas();
    const inside = roofs.some(r => tx >= r.x && tx <= r.x + r.w - 1 && ty >= r.y && ty <= r.y + r.h - 1);
    const target = inside ? 0.10 : 1;
    this.roofAlpha += (target - this.roofAlpha) * 0.15;
    this.roof.alpha = this.roofAlpha;
  }

  roofAreas() {
    const map = this.map;
    const areas = [];
    /* 小屋 3x3 + 屋檐 */
    const meta = this._meta || { houses: [], station: null, tower: null };
    meta.houses.forEach(hh => areas.push({ x: hh.x - 1, y: hh.y - 1, w: 5, h: 5 }));
    if (meta.station) areas.push({ x: meta.station.x - 1, y: meta.station.y - 1, w: 5, h: 4 });
    if (meta.tower) areas.push({ x: meta.tower.x - 1, y: meta.tower.y - 3, w: 5, h: 7 });
    return areas;
  }

  /* ---- 触发检测 ---- */
  checkTrigger() {
    const s = this.scale;
    const tx = Math.floor(this.px / (TILE * s));
    const ty = Math.floor(this.py / (TILE * s));
    const tr = this.map.triggers.find(t => t.x === tx && t.y === ty);
    if (tr) {
      const key = tr.x + '_' + tr.y;
      if (key !== this.lastTriggerKey && this.onTrigger) {
        this.lastTriggerKey = key;
        this.onTrigger(tr.type);
      }
    } else {
      this.lastTriggerKey = '';
    }
  }

  /* ---- 状态 ---- */
  setMeta(meta) { this._meta = meta; }
  setOnTrigger(fn) { this.onTrigger = fn; }
  getPos() { return { x: this.px, y: this.py }; }
  hide() {
    this.active = false;
    this.keys.clear();
    this.tapTarget = null;
    this.container.removeChildren();
    this.player = null;
  }
}

/* 导出地图元数据 */
export const MAPS = {
  village: { rows: VILLAGE_ROWS, meta: META_VILLAGE, spawn: { x: 8, y: 4 } },
  songshan: { rows: SONGSHAN_ROWS, meta: META_SONGSHAN, spawn: { x: 1, y: 8 } }
};
