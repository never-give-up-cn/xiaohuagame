/* =====================================================
   稀疏无限世界地图（参考正交载具 demo）
   - 瓦片稀疏存储：Map<"x,y", 类型>，剧情解锁区域才生成
   - 初始区域：火车站 / 停车场 / 高速起始段（demo 地图）
   - 剧情解锁：向东西南北拓展（村庄/隧道/服务区/集镇/山路/收费站/森林预留）
   - 固定视口 + 镜头跟随（角色/载具）
===================================================== */
import { TILE, hash2, getCharFrames } from './pixel.js';
import { CHARACTERS } from './data.js';

/* ---- 瓦片类型（与 demo 一致） ---- */
export const T = {
  GRASS: 0, ROAD: 1, WALL: 2, FLOOR: 3, RAIL: 6, STATION: 7, HIGHWAY: 8, CARPARK: 9,
  TREE: 10, WATER: 11, FENCE: 12, LAMP: 13, HOUSE: 14, TOWER: 15, PLATFORM: 16, BUSH: 17
};
const WALKABLE = new Set([T.GRASS, T.ROAD, T.FLOOR, T.STATION, T.CARPARK, T.PLATFORM, T.BUSH, T.RAIL]);
export function isWalkable(t) { return WALKABLE.has(t); }

/* =====================================================
   稀疏瓦片存储
===================================================== */
const tiles = new Map();
const unlocked = new Set();
const key = (x, y) => x + ',' + y;

export function getTile(x, y) { return tiles.get(key(x, y)) ?? T.GRASS; }
export function setTile(x, y, t) { tiles.set(key(x, y), t); }
export function isUnlocked(name) { return unlocked.has(name); }
export function unlockRegion(name) {
  if (unlocked.has(name)) return;
  unlocked.add(name);
  const g = REGIONS[name];
  if (g && g.gen) g.gen();
}

/* ---- 铺一块区域（rect 内填默认类型） ---- */
function fillRect(x0, y0, x1, y1, t) {
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) setTile(x, y, t);
}

/* =====================================================
   区域生成器
===================================================== */
/* ---- 初始区域：火车站 + 停车场 + 高速起始段（demo 地图 30x11 稀疏化） ---- */
function genStationArea() {
  /* 外围墙（西墙 y=5 留通道接山村） */
  fillRect(0, 0, 29, 0, T.WALL);
  fillRect(0, 10, 29, 10, T.WALL);
  for (let y = 0; y <= 10; y++) { if (y !== 5) setTile(0, y, T.WALL); }
  setTile(0, 5, T.ROAD);
  fillRect(29, 0, 29, 10, T.WALL);
  /* 站房（左上） */
  fillRect(3, 2, 5, 5, T.WALL);
  fillRect(4, 3, 4, 4, T.FLOOR);
  /* 站台 + 铁轨 */
  fillRect(7, 2, 22, 2, T.STATION);
  fillRect(7, 6, 22, 6, T.STATION);
  fillRect(8, 3, 22, 5, T.RAIL);
  /* 站台端点 */
  setTile(7, 3, T.STATION); setTile(7, 4, T.STATION); setTile(7, 5, T.STATION);
  setTile(22, 3, T.STATION); setTile(22, 4, T.STATION); setTile(22, 5, T.STATION);
  /* 停车场 */
  fillRect(3, 7, 8, 8, T.CARPARK);
  /* 停车场道路 → 高速 */
  fillRect(9, 7, 22, 8, T.ROAD);
  /* 高速起始段 */
  fillRect(0, 9, 29, 9, T.HIGHWAY);
  /* 装饰 */
  setTile(2, 1, T.TREE); setTile(1, 2, T.TREE); setTile(24, 1, T.TREE); setTile(26, 2, T.TREE);
  setTile(2, 6, T.LAMP); setTile(25, 6, T.LAMP);
  setTile(1, 4, T.BUSH); setTile(27, 4, T.BUSH);
  /* 草地基底 */
  for (let x = 1; x <= 28; x++) for (let y = 1; y <= 8; y++) {
    if (getTile(x, y) === undefined) {
      const r = hash2(x, y, 2);
      setTile(x, y, r < 0.04 ? T.TREE : T.GRASS);
    }
  }
  /* 高速连接口 */
  setTile(3, 8, T.ROAD); setTile(8, 8, T.ROAD);
}

/* ---- 鹏展大厦（第一章终点，高速向东延伸后解锁） ---- */
function genTower() {
  /* 高速延伸 30..44 */
  for (let x = 30; x <= 44; x++) {
    setTile(x, 9, T.HIGHWAY);
    for (let y = 6; y <= 12; y++) {
      if (getTile(x, y) === undefined) {
        const r = hash2(x, y, 9);
        setTile(x, y, r < 0.12 ? T.TREE : T.GRASS);
      }
    }
    setTile(x, 8, T.GRASS); setTile(x, 10, T.GRASS);
  }
  /* 大厦 + 门前广场 */
  fillRect(36, 5, 41, 9, T.TOWER);
  fillRect(34, 10, 43, 10, T.PLATFORM);
  fillRect(34, 11, 43, 11, T.ROAD);
  /* 高速出口 */
  setTile(36, 9, T.HIGHWAY);
}

/* ---- 山村 · 家（第一章开场，火车站西侧，路通火车站） ---- */
function genVillage() {
  for (let x = -18; x <= -1; x++) for (let y = -10; y <= 10; y++) {
    const r = hash2(x, y, 1);
    setTile(x, y, r < 0.10 ? T.TREE : (r < 0.16 ? T.BUSH : T.GRASS));
  }
  /* 池塘 */
  fillRect(-15, -8, -12, -5, T.WATER);
  /* 家：小屋（3x3，墙 + 内部地板/土炕） */
  fillRect(-8, -4, -6, -2, T.WALL);      // 北墙
  fillRect(-8, -4, -8, 0, T.WALL);       // 西墙
  fillRect(-6, -4, -6, 0, T.WALL);       // 东墙
  fillRect(-8, 0, -6, 0, T.WALL);        // 南墙
  fillRect(-7, -3, -7, -1, T.FLOOR);     // 室内
  fillRect(-7, -1, -7, -1, T.PLATFORM);  // 土炕（南侧）
  setTile(-8, 1, T.PLATFORM);            // 门口
  /* 家门口 → 火车站的路 */
  for (let y = 2; y <= 5; y++) setTile(-8, y, T.ROAD);
  for (let x = -8; x <= -1; x++) setTile(x, 5, T.ROAD);
  /* 栅栏 */
  for (let x = -14; x <= -9; x++) { setTile(x, -9, T.FENCE); setTile(x, 8, T.FENCE); }
  for (let y = -9; y <= 8; y++) { setTile(-16, y, T.FENCE); }
}
/* ---- 学校（教学楼天台 + 教室 + 厕所 + 操场） ---- */
function genSchool() {
  for (let x = 62; x <= 96; x++) for (let y = 0; y <= 22; y++) {
    if (getTile(x, y) === undefined) {
      const r = hash2(x, y, 21);
      setTile(x, y, r < 0.06 ? T.TREE : (r < 0.10 ? T.BUSH : T.GRASS));
    }
  }
  /* 教学楼（天台平面 + 墙沿） */
  fillRect(64, 2, 80, 7, T.PLATFORM);
  fillRect(64, 2, 80, 2, T.WALL);
  fillRect(64, 2, 64, 7, T.WALL);
  fillRect(80, 2, 80, 7, T.WALL);
  fillRect(64, 7, 80, 7, T.WALL);
  /* 教室（楼内） */
  fillRect(65, 8, 79, 11, T.FLOOR);
  fillRect(65, 8, 79, 8, T.WALL);
  fillRect(65, 11, 79, 11, T.WALL);
  for (let x = 67; x <= 77; x += 2) for (let y = 9; y <= 10; y++) setTile(x, y, T.BUSH);
  setTile(72, 12, T.PLATFORM);   // 教室门口
  /* 厕所（楼侧） */
  fillRect(82, 3, 87, 6, T.WALL);
  fillRect(83, 4, 86, 5, T.FLOOR);
  setTile(84, 7, T.PLATFORM);
  /* 操场 */
  fillRect(64, 13, 88, 20, T.GRASS);
  fillRect(66, 14, 80, 19, T.ROAD);   // 篮球场
  /* 校门口 */
  fillRect(70, 21, 78, 21, T.ROAD);
}
/* ---- 别墅区（楚家 + 陈家） ---- */
function genVilla() {
  for (let x = 62; x <= 94; x++) for (let y = -22; y <= -2; y++) {
    if (getTile(x, y) === undefined) {
      const r = hash2(x, y, 23);
      setTile(x, y, r < 0.05 ? T.TREE : (r < 0.09 ? T.BUSH : T.GRASS));
    }
  }
  fillRect(64, -16, 76, -6, T.WALL);      // 楚家
  fillRect(65, -15, 75, -7, T.FLOOR);
  setTile(70, -5, T.PLATFORM);
  fillRect(80, -16, 92, -6, T.WALL);      // 陈家
  fillRect(81, -15, 91, -7, T.FLOOR);
  setTile(86, -5, T.PLATFORM);
  for (let x = 70; x <= 86; x++) setTile(x, -4, T.ROAD);
  for (let y = -4; y <= 20; y++) { setTile(78, y, T.ROAD); setTile(88, y, T.ROAD); }
}
/* ---- 银行 ---- */
function genBank() {
  for (let x = 30; x <= 37; x++) for (let y = -8; y <= -1; y++) {
    if (getTile(x, y) === undefined) setTile(x, y, hash2(x, y, 27) < 0.08 ? T.TREE : T.GRASS);
  }
  fillRect(31, -7, 36, -2, T.WALL);
  fillRect(32, -6, 35, -3, T.FLOOR);
  fillRect(32, -4, 35, -4, T.WALL);      // 柜台
  setTile(33, -1, T.PLATFORM);           // 大门
  for (let y = -1; y <= 1; y++) setTile(33, y, T.ROAD);
}
/* ---- 医院 ---- */
function genHospital() {
  for (let x = 48; x <= 58; x++) for (let y = -8; y <= 0; y++) {
    if (getTile(x, y) === undefined) setTile(x, y, hash2(x, y, 29) < 0.06 ? T.TREE : T.GRASS);
  }
  fillRect(49, -7, 57, -2, T.WALL);
  fillRect(50, -6, 56, -3, T.FLOOR);
  fillRect(50, -6, 56, -6, T.WALL);
  setTile(53, -1, T.PLATFORM);           // 大门
  for (let y = -1; y <= 1; y++) setTile(53, y, T.ROAD);
}
function genTunnel() {
  for (let x = 46; x <= 60; x++) {
    for (let y = 6; y <= 12; y++) {
      setTile(x, y, T.WALL);
      if (y === 9) setTile(x, y, T.HIGHWAY);
    }
  }
  for (let x = 42; x <= 46; x++) for (let y = 6; y <= 12; y++) {
    if (getTile(x, y) === undefined) setTile(x, y, hash2(x, y, 11) < 0.15 ? T.TREE : T.GRASS);
  }
}
function genService() {
  for (let x = 48; x <= 58; x++) for (let y = 4; y <= 14; y++) {
    if (getTile(x, y) === undefined) setTile(x, y, T.GRASS);
  }
  fillRect(50, 6, 56, 12, T.FLOOR);
  fillRect(50, 6, 56, 6, T.WALL);
  fillRect(50, 12, 56, 12, T.WALL);
  fillRect(50, 6, 50, 12, T.WALL);
  fillRect(56, 6, 56, 12, T.WALL);
}
function genTown() {
  for (let x = 60; x <= 82; x++) for (let y = 2; y <= 16; y++) {
    if (getTile(x, y) === undefined) setTile(x, y, hash2(x, y, 13) < 0.07 ? T.TREE : T.GRASS);
  }
  fillRect(62, 7, 80, 11, T.ROAD);
  fillRect(64, 4, 68, 6, T.FLOOR);
  fillRect(74, 4, 78, 6, T.FLOOR);
  setTile(64, 4, T.WALL); setTile(68, 4, T.WALL); setTile(64, 6, T.WALL); setTile(68, 6, T.WALL);
  setTile(74, 4, T.WALL); setTile(78, 4, T.WALL); setTile(74, 6, T.WALL); setTile(78, 6, T.WALL);
}
function genMountain() {
  for (let x = -16; x <= 30; x++) for (let y = -24; y <= -8; y++) {
    const d = Math.abs(y + 16);
    setTile(x, y, d < 5 ? T.WALL : T.GRASS);
  }
  for (let x = -10; x <= 20; x++) { setTile(x, -14, T.ROAD); setTile(x, -13, T.ROAD); }
}
function genToll() {
  for (let x = 84; x <= 92; x++) {
    setTile(x, 9, T.HIGHWAY);
    if (x === 88) { setTile(x, 8, T.WALL); setTile(x, 10, T.WALL); }
  }
  setTile(88, 7, T.LAMP); setTile(88, 11, T.LAMP);
}
function genForest() {
  for (let x = 92; x <= 140; x++) for (let y = 0; y <= 20; y++) {
    const r = hash2(x, y, 17);
    setTile(x, y, r < 0.35 ? T.TREE : (r < 0.45 ? T.BUSH : T.GRASS));
  }
  for (let x = 92; x <= 140; x++) { setTile(x, 9, T.HIGHWAY); setTile(x, 10, T.HIGHWAY); }
}

const REGIONS = {
  station_area: { gen: genStationArea },
  tower: { gen: genTower },
  school: { gen: genSchool },
  villa: { gen: genVilla },
  bank: { gen: genBank },
  hospital: { gen: genHospital },
  village: { gen: genVillage },
  tunnel: { gen: genTunnel },
  service: { gen: genService },
  town: { gen: genTown },
  mountain: { gen: genMountain },
  toll: { gen: genToll },
  forest: { gen: genForest }
};

/* =====================================================
   实体（人物）：像素小人，可绑定载具
===================================================== */
export class Entity {
  constructor(id, cfg, x, y) {
    this.id = id;
    this.cfg = cfg;
    this.frames = getCharFrames(cfg);
    this.x = x; this.y = y;           // 世界像素坐标（脚底）
    this.dir = 'down';
    this.onVehicle = null;            // 绑定载具
    this.seatOffset = { x: 0, y: 0 };
    this.frame = 0;
    this.animT = 0;
    this.moving = false;
    this.walkPath = null;             // {pts, i, t, stepDur}
    this.walkTimer = null;
    this.alpha = 1;
    this.rot = 0;
  }
  bind(vehicle, offX, offY) {
    this.onVehicle = vehicle;
    this.seatOffset = { x: offX, y: offY };
    vehicle.passengers.push(this);
  }
  unbind() {
    if (this.onVehicle) {
      this.onVehicle.passengers = this.onVehicle.passengers.filter(p => p !== this);
      this.onVehicle = null;
    }
  }
  /* 世界位置（含载具） */
  getPos() {
    if (this.onVehicle) {
      return { x: this.onVehicle.x + this.onVehicle.w / 2 + this.seatOffset.x, y: this.onVehicle.y + this.onVehicle.h / 2 + this.seatOffset.y };
    }
    return { x: this.x, y: this.y };
  }
  /* BFS 寻路（稀疏地图） */
  findPath(sx, sy, tx, ty) {
    if (!isWalkable(getTile(tx, ty))) return null;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const prev = new Map();
    const q = [[sx, sy]];
    prev.set(sx + ',' + sy, null);
    while (q.length) {
      const [cx, cy] = q.shift();
      if (cx === tx && cy === ty) break;
      for (const [dx, dy] of dirs) {
        const nx = cx + dx, ny = cy + dy;
        const k = nx + ',' + ny;
        if (!isWalkable(getTile(nx, ny)) || prev.has(k)) continue;
        prev.set(k, [cx, cy]);
        q.push([nx, ny]);
      }
    }
    if (!prev.has(tx + ',' + ty)) return null;
    const path = [];
    let cur = [tx, ty];
    while (cur) { path.push(cur); cur = prev.get(cur[0] + ',' + cur[1]); }
    return path.reverse();
  }
  async moveTo(tx, ty, speed) {
    const fromTx = Math.floor(this.x / TILE);
    const fromTy = Math.floor(this.y / TILE);
    const path = this.findPath(fromTx, fromTy, tx, ty);
    if (!path) return;
    const pts = path.map(([x, y]) => ({ x: (x + 0.5) * TILE, y: (y + 1) * TILE }));
    await new Promise(res => {
      this.walkPath = { pts, i: 0, t: 0, stepDur: TILE / (speed || 170), onDone: res };
      this.walkTimer = setTimeout(() => {
        if (this.walkPath) {
          const last = this.walkPath.pts[this.walkPath.pts.length - 1];
          this.x = last.x; this.y = last.y;
          const cb = this.walkPath.onDone;
          this.walkPath = null;
          cb();
        }
      }, pts.length * (TILE / (speed || 170)) * 1000 + 2000);
    });
  }
  stepPath(dtSec) {
    const p = this.walkPath;
    if (!p) return;
    p.t += dtSec;
    if (p.t >= p.stepDur) {
      p.t -= p.stepDur; p.i++;
      if (p.i >= p.pts.length) {
        const last = p.pts[p.pts.length - 1];
        this.x = last.x; this.y = last.y;
        clearTimeout(this.walkTimer);
        this.walkPath = null;
        this.moving = false;
        const cb = p.onDone; if (cb) cb();
        return;
      }
    }
    const p0 = p.pts[Math.min(p.i, p.pts.length - 1)];
    const p1 = p.pts[Math.min(p.i + 1, p.pts.length - 1)];
    const t = p.t / p.stepDur;
    this.x = p0.x + (p1.x - p0.x) * t;
    this.y = p0.y + (p1.y - p0.y) * t;
    const dx = p1.x - p0.x, dy = p1.y - p0.y;
    if (Math.abs(dx) > Math.abs(dy)) this.dir = dx < 0 ? 'left' : 'right';
    else this.dir = dy < 0 ? 'up' : 'down';
    this.moving = true;
    this.animT += dtSec;
  }
  /* 帧选择 */
  frameIdx() {
    const key = this.dir === 'left' || this.dir === 'right' ? 'side' : this.dir;
    return this.moving ? (Math.floor(this.animT * 8) % 4) : 0;
  }
  getFrame() {
    const key = this.dir === 'left' || this.dir === 'right' ? 'side' : this.dir;
    return this.frames[key][this.frameIdx()];
  }
  /* 绘制（世界坐标 → 屏幕） */
  draw(ctx, cam) {
    const p = this.getPos();
    const sx = p.x - cam.x, sy = p.y - cam.y;
    const f = this.getFrame();
    const flip = this.dir === 'left' ? -1 : 1;
    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.translate(sx, sy);
    if (this.rot) ctx.rotate(this.rot);
    ctx.scale(flip * 1.8, 1.8);
    ctx.drawImage(f, -8, -20);
    ctx.restore();
  }
  drawAt(ctx, sx, sy) {
    const f = this.getFrame();
    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.drawImage(f, sx - 8 * 1.8, sy - 20 * 1.8, 16 * 1.8, 24 * 1.8);
    ctx.restore();
  }
}

/* =====================================================
   载具（火车 / 小汽车）
===================================================== */
export class Vehicle {
  constructor(kind, img) {
    this.kind = kind;
    this.img = img;
    this.x = 0; this.y = 0;           // 世界像素坐标（左上角，与 demo 一致）
    this.w = kind === 'train' ? TILE * 2.2 : TILE * 1.6;
    this.h = kind === 'train' ? TILE * 0.9 : TILE * 0.75;
    this.speed = 0;
    this.path = [];                   // 路径点 {x, y}（左上角坐标）
    this.pointIdx = 1;
    this.dir = 'right';
    this.paused = false;
    this.arrived = false;
    this.passengers = [];
    this.rot = 0;
  }
  center() { return { x: this.x + this.w / 2, y: this.y + this.h / 2 }; }
  update(dtSec) {
    const target = this.path[this.pointIdx];
    if (!target || this.paused) return;
    const dx = target.x - this.x, dy = target.y - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist < this.speed * dtSec) {
      this.x = target.x; this.y = target.y;
      this.pointIdx++;
      if (this.pointIdx >= this.path.length) { this.paused = true; this.arrived = true; }
    } else {
      this.x += (dx / dist) * this.speed * dtSec;
      this.y += (dy / dist) * this.speed * dtSec;
      if (Math.abs(dx) > Math.abs(dy)) this.dir = dx > 0 ? 'right' : 'left';
      else this.dir = dy > 0 ? 'down' : 'up';
    }
    this.rot = (this.dir === 'up' || this.dir === 'down') ? Math.PI / 2 : 0;
  }
  draw(ctx, cam) {
    const sx = this.x - cam.x, sy = this.y - cam.y;
    ctx.save();
    ctx.translate(sx + this.w / 2, sy + this.h / 2);
    if (this.rot) ctx.rotate(this.rot);
    ctx.drawImage(this.img, -this.w / 2, -this.h / 2, this.w, this.h);
    ctx.restore();
  }
}

/* =====================================================
   镜头（固定视口跟随）
===================================================== */
export class Camera {
  constructor(viewW, viewH) {
    this.viewW = viewW;
    this.viewH = viewH;
    this.x = 0; this.y = 0;
    this.target = null;
  }
  follow(target) { this.target = target; }
  update(dtSec) {
    if (!this.target) return;
    const tx = this.target.x - this.viewW / 2;
    const ty = this.target.y - this.viewH / 2;
    const k = Math.min(1, dtSec * 4);
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k;
  }
}

export { REGIONS };
