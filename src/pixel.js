/* =====================================================
   像素风系统：16x24 像素小精灵（四向行走）+ 像素 tile 地图纹理
   （参考 Reverie / 星露谷物语 的老式 RPG 像素风格）
===================================================== */
import { Texture } from 'pixi.js';
import { CHARACTERS } from './data.js';

export const TILE = 10;           // 每个 tile 的像素尺寸（地图纹理内）

/* 确定性伪随机（同坐标同结果，保证纹理稳定） */
function hash2(x, y, seed = 0) {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/* =====================================================
   像素小精灵：16x24，dir ∈ down/up/side，frame ∈ 0..3
===================================================== */
export function drawPixelChar(cfg, dir, frame) {
  const cv = document.createElement('canvas');
  cv.width = 16; cv.height = 24;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;

  const SK = cfg.skin, HR = cfg.hair, SH = cfg.shirt, PN = cfg.pants;
  const walk = frame % 2 === 1;                 // 奇数帧为迈步
  const lift = walk ? 2 : 0;                    // 迈步腿抬高
  const swing = walk ? 1 : 0;                   // 摆臂

  /* ---- 腿 ---- */
  c.fillStyle = PN;
  if (dir === 'side') {
    /* 侧身：一前一后 */
    c.fillRect(5, 19 - (walk ? 2 : 0), 3, 5);
    c.fillRect(9, 19 - (walk ? 0 : 2), 3, 5);
  } else {
    c.fillRect(5, 19 - (frame === 1 ? lift : 0), 2, 5 - (frame === 1 ? lift : 0));
    c.fillRect(9, 19 - (frame === 0 ? lift : 0), 2, 5 - (frame === 0 ? lift : 0));
  }
  /* 鞋 */
  c.fillStyle = '#2b2b2b';
  c.fillRect(4, 23, 3, 1);
  c.fillRect(9, 23, 3, 1);

  /* ---- 身体 ---- */
  c.fillStyle = SH;
  if (dir === 'side') c.fillRect(4, 11, 8, 8);
  else c.fillRect(3, 10, 10, 9);
  /* 腰带 */
  c.fillStyle = '#3a3a3a';
  c.fillRect(dir === 'side' ? 4 : 3, 17, dir === 'side' ? 8 : 10, 2);
  /* 手臂 */
  c.fillStyle = SH;
  if (dir === 'side') {
    c.fillRect(2, 11, 2, 7 - swing);
    c.fillRect(12, 11, 2, 7 - (swing ? 0 : 1));
  } else {
    c.fillRect(3, 10 + (frame === 1 ? swing : 0), 2, 7);
    c.fillRect(11, 10 + (frame === 0 ? swing : 0), 2, 7);
  }
  /* 手 */
  c.fillStyle = SK;
  if (dir === 'side') { c.fillRect(2, 18 - swing, 2, 1); c.fillRect(12, 17, 2, 1); }
  else { c.fillRect(3, 17, 2, 1); c.fillRect(11, 17, 2, 1); }

  /* ---- 头 ---- */
  c.fillStyle = SK;
  c.fillRect(4, 2, 8, 7);
  /* 头发 */
  c.fillStyle = HR;
  c.fillRect(3, 0, 10, 3);
  c.fillRect(3, 1, 2, 3);
  c.fillRect(11, 1, 2, 3);
  c.fillRect(dir === 'up' ? 3 : 4, 4, dir === 'up' ? 10 : 8, dir === 'up' ? 3 : 1);
  /* 头巾（黑曼巴） */
  if (cfg.bandana) {
    c.fillStyle = '#5a4a3a';
    c.fillRect(3, 2, 10, 2);
    c.fillRect(12, 2, 2, 3);
  }
  /* 脸（up 方向无脸） */
  if (dir !== 'up') {
    /* 眼睛 */
    c.fillStyle = '#1a1a1a';
    if (dir === 'side') c.fillRect(7, 4, 2, 2);
    else { c.fillRect(5, 4, 2, 2); c.fillRect(9, 4, 2, 2); }
    /* 嘴 */
    c.fillStyle = '#a05a4a';
    c.fillRect(dir === 'side' ? 7 : 7, 7, 2, 1);
    /* 眼镜（眼镜男） */
    if (cfg.glasses) {
      c.fillStyle = '#2a2a2a';
      c.fillRect(4, 4, 8, 1);
      c.fillRect(4, 6, 8, 1);
      c.fillRect(5, 3, 2, 3);
      c.fillRect(9, 3, 2, 3);
    }
  }
  return cv;
}

/* 预生成角色的全部动画帧（4 方向 × 4 帧） */
export function makeCharTextures(cfg) {
  const frames = {};
  ['down', 'up', 'side'].forEach(dir => {
    frames[dir] = [0, 1, 0, 2].map(f => Texture.from(drawPixelChar(cfg, dir, f)));
  });
  return frames;
}

/* =====================================================
   像素 tile 地图
===================================================== */
const TILES = {
  '.': { walk: true },    // 草地/地板
  ',': { walk: true },    // 深草
  '#': { walk: true },    // 道路/过道
  '=': { walk: true },    // 站台
  'C': { walk: true },    // 出租车停靠点
  'S': { walk: true },    // 触发点（山路/站台）
  'd': { walk: true },    // 门口/地面
  '~': { walk: false },   // 水
  'T': { walk: false },   // 树
  'F': { walk: false },   // 栅栏
  'H': { walk: false },   // 小屋
  'R': { walk: false },   // 火车站
  'B': { walk: false },   // 大厦/楼体
  'L': { walk: false },   // 路灯
  'W': { walk: false },   // 车窗/墙
  's': { walk: false },   // 座椅
  'k': { walk: false },   // 仪表台
  'r': { walk: false }    // 铁轨（火车专用，不可行走）
};

export function parseMap(rows) {
  const h = rows.length, w = rows[0].length;
  const walk = [];
  const triggers = [];
  rows.forEach((row, y) => {
    walk[y] = [];
    [...row].forEach((ch, x) => {
      const t = TILES[ch] || { walk: true };
      walk[y][x] = t.walk;
      if (ch === 'S' || ch === 'C') triggers.push({ x, y, type: ch });
    });
  });
  return { w, h, walk, triggers };
}

/* ---- 单个 tile 像素绘制（地面层） ---- */
function drawGroundTile(c, ch, x, y, seed) {
  switch (ch) {
    case '.': {
      c.fillStyle = '#4e7a3a';
      c.fillRect(x, y, TILE, TILE);
      /* 草杂点 */
      for (let i = 0; i < 5; i++) {
        const px = x + Math.floor(hash2(x * 7 + i, y * 3, seed) * TILE);
        const py = y + Math.floor(hash2(x * 11 + i, y * 5, seed + 1) * TILE);
        c.fillStyle = hash2(x + i, y, seed + 2) > 0.5 ? '#3f6a30' : '#5c8a44';
        c.fillRect(px, py, 1, 1);
      }
      break;
    }
    case ',': {
      c.fillStyle = '#3f6a30';
      c.fillRect(x, y, TILE, TILE);
      for (let i = 0; i < 6; i++) {
        c.fillStyle = '#4e7a3a';
        c.fillRect(x + Math.floor(hash2(x * 5 + i, y * 9, seed) * TILE), y + Math.floor(hash2(x * 13 + i, y * 7, seed + 1) * TILE), 1, 1);
      }
      break;
    }
    case '#': {
      c.fillStyle = '#a8906a';
      c.fillRect(x, y, TILE, TILE);
      /* 路面石子 */
      for (let i = 0; i < 3; i++) {
        c.fillStyle = hash2(x + i, y, seed) > 0.5 ? '#b89e74' : '#98805c';
        c.fillRect(x + Math.floor(hash2(x * 3 + i, y * 7, seed) * TILE), y + Math.floor(hash2(x * 9 + i, y * 11, seed + 1) * TILE), 1, 1);
      }
      break;
    }
    case '=': {
      c.fillStyle = '#8a8a92';
      c.fillRect(x, y, TILE, TILE);
      c.fillStyle = '#70707a';
      c.fillRect(x, y, TILE, 2);
      break;
    }
    case '~': {
      c.fillStyle = '#4a7aa8';
      c.fillRect(x, y, TILE, TILE);
      c.fillStyle = '#5c8cc0';
      c.fillRect(x + Math.floor(hash2(x, y, seed) * 6), y + 2 + Math.floor(hash2(y, x, seed + 3) * 4), 2, 1);
      break;
    }
    case 'T': {
      /* 树干（地面） */
      c.fillStyle = '#5a3f2a';
      c.fillRect(x + 3, y + 5, 4, 5);
      c.fillRect(x + 4, y + 7, 2, 3);
      break;
    }
    case 'F': {
      c.fillStyle = '#7a6a52';
      c.fillRect(x + 3, y, 4, TILE);
      c.fillRect(x + 4, y, 2, 2);
      break;
    }
    case 'C': {
      /* 出租车停靠点：路面 + 指示 */
      c.fillStyle = '#a8906a';
      c.fillRect(x, y, TILE, TILE);
      c.fillStyle = '#f0c75e';
      c.fillRect(x + 3, y + 3, 4, 1);
      c.fillRect(x + 3, y + 5, 4, 1);
      break;
    }
    case 'S': {
      c.fillStyle = '#b8a47a';
      c.fillRect(x, y, TILE, TILE);
      c.fillStyle = '#e8d8a8';
      c.fillRect(x + 2, y + 4, 6, 2);
      break;
    }
    case 'W': {
      /* 车窗/墙 */
      c.fillStyle = '#4a5a6a';
      c.fillRect(x, y, TILE, TILE);
      c.fillStyle = '#6a7a8a';
      c.fillRect(x + 1, y + 1, TILE - 2, 2);
      break;
    }
    case 's': {
      /* 座椅（俯视） */
      c.fillStyle = '#5d3f6e';
      c.fillRect(x, y, TILE, TILE);
      c.fillStyle = '#6d4f7e';
      c.fillRect(x, y, TILE, 3);
      c.fillStyle = '#3a2a4a';
      c.fillRect(x + 1, y + 5, TILE - 2, TILE - 6);
      break;
    }
    case 'k': {
      /* 仪表台 */
      c.fillStyle = '#2a241c';
      c.fillRect(x, y, TILE, TILE);
      c.fillStyle = '#3a3028';
      c.fillRect(x + 2, y + 2, TILE - 4, 3);
      break;
    }
    case 'd': {
      /* 门口/室内地面 */
      c.fillStyle = '#7a6a5a';
      c.fillRect(x, y, TILE, TILE);
      c.fillStyle = '#8a7a68';
      c.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
      break;
    }
    case 'r': {
      /* 铁轨（俯视）：路基 + 枕木 + 钢轨 */
      c.fillStyle = '#4a4238';
      c.fillRect(x, y, TILE, TILE);
      c.fillStyle = '#6b5540';
      for (let i = 2; i < TILE; i += 5) c.fillRect(x, y + i, TILE, 2);
      c.fillStyle = '#9aa0a6';
      c.fillRect(x, y + 2, TILE, 1);
      c.fillRect(x, y + TILE - 3, TILE, 1);
      break;
    }
    default:
      c.fillStyle = '#4e7a3a';
      c.fillRect(x, y, TILE, TILE);
  }
}

/* ---- 建筑（地面层基座 + 家具） ---- */
function drawHouseGround(c, x, y) {
  /* 3x3 小屋内部地面（木地板） */
  c.fillStyle = '#8a6a4a';
  c.fillRect(x, y, TILE * 3, TILE * 3);
  c.fillStyle = '#7a5c3e';
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    c.fillRect(x + i * TILE, y + j * TILE, TILE, TILE);
    c.fillRect(x + i * TILE, y + j * TILE, TILE, 1);
    c.fillRect(x + i * TILE, y + j * TILE, 1, TILE);
  }
  /* 土炕（下） */
  c.fillStyle = '#5a4a38';
  c.fillRect(x + TILE, y + TILE * 2 - 3, TILE, 3);
  /* 桌子 + 茴香豆碟 */
  c.fillStyle = '#6b4a30';
  c.fillRect(x + TILE + 2, y + TILE + 3, 6, 2);
  c.fillStyle = '#c9a86a';
  c.fillRect(x + TILE + 3, y + TILE + 2, 4, 2);
  /* 木窗（透光） */
  c.fillStyle = '#f5b06b';
  c.fillRect(x + 1, y + TILE + 2, 5, 5);
  c.fillStyle = '#4a3520';
  c.fillRect(x + 1, y + TILE + 4, 5, 1);
}

function drawStationGround(c, x, y) {
  /* 3x2 站台 */
  c.fillStyle = '#6a6a72';
  c.fillRect(x, y, TILE * 3, TILE * 2);
  c.fillStyle = '#80808a';
  c.fillRect(x, y, TILE * 3, 3);
}

function drawGroupGround(c, x, y) {
  /* 大厦入口（3x2 门口广场） */
  c.fillStyle = '#39445a';
  c.fillRect(x, y, TILE * 3, TILE * 2);
  c.fillStyle = '#f0c75e';
  c.fillRect(x + TILE + 2, y + 3, 6, 2);
}

/* ---- 物体层（树冠 / 路灯） ---- */
function drawObjectTile(c, ch, x, y, seed) {
  if (ch === 'T') {
    c.fillStyle = '#2f5a2f';
    c.fillRect(x - 2, y - 6, TILE + 4, TILE);
    c.fillRect(x, y - 9, TILE, 4);
    c.fillStyle = '#3a6a3a';
    c.fillRect(x - 2, y - 6, TILE + 4, 2);
  } else if (ch === 'L') {
    c.fillStyle = '#39445a';
    c.fillRect(x + 4, y, 2, TILE);
    c.fillStyle = '#ffe9b8';
    c.fillRect(x + 2, y - 3, 6, 3);
  }
}

/* ---- 屋顶层 ---- */
function drawRoof(c, x, y, w, h, color, ridge) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
  c.fillStyle = 'rgba(0,0,0,0.18)';
  c.fillRect(x, y, w, 3);
  if (ridge) {
    c.fillStyle = 'rgba(0,0,0,0.25)';
    c.fillRect(x + w / 2 - 2, y, 4, h);
  }
  /* 瓦片线 */
  c.fillStyle = 'rgba(0,0,0,0.10)';
  for (let i = 1; i < h / 5; i++) c.fillRect(x, y + i * 5, w, 1);
}

/* =====================================================
   构建地图：地面层 / 物体层 / 屋顶层 / 碰撞 / 触发
   meta 描述建筑位置：
   { houses: [{x,y}], station: {x,y} | null, tower: {x,y} | null, lamps: [[x,y]...] }
===================================================== */
export function buildMap(rows, meta) {
  meta = meta || {};
  const parsed = parseMap(rows);
  const w = parsed.w, h = parsed.h;
  const W = w * TILE, H = h * TILE;

  const groundCv = document.createElement('canvas');
  groundCv.width = W; groundCv.height = H;
  const gc = groundCv.getContext('2d');
  gc.imageSmoothingEnabled = false;

  const objectCv = document.createElement('canvas');
  objectCv.width = W; objectCv.height = H;
  const oc = objectCv.getContext('2d');
  oc.imageSmoothingEnabled = false;

  /* 地面 tile */
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    drawGroundTile(gc, ch, x * TILE, y * TILE, 42);
  }));

  /* 建筑地面 */
  (meta.houses || []).forEach(hh => drawHouseGround(gc, hh.x * TILE, hh.y * TILE));
  if (meta.station) drawStationGround(gc, meta.station.x * TILE, meta.station.y * TILE);
  if (meta.tower) drawGroupGround(gc, meta.tower.x * TILE, meta.tower.y * TILE);

  /* 物体层 */
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === 'T' || ch === 'L') drawObjectTile(oc, ch, x * TILE, y * TILE, 7);
  }));

  /* 屋顶层（独立 canvas，整体可调 alpha） */
  const roofCv = document.createElement('canvas');
  roofCv.width = W; roofCv.height = H;
  const rc = roofCv.getContext('2d');
  rc.imageSmoothingEnabled = false;
  (meta.houses || []).forEach(hh => drawRoof(rc, hh.x * TILE - 3, hh.y * TILE - 8, TILE * 3 + 6, TILE * 3 + 8, '#8a4a3a', true));
  if (meta.station) drawRoof(rc, meta.station.x * TILE - 4, meta.station.y * TILE - 6, TILE * 3 + 8, TILE * 2 + 6, '#5a6a7a', false);
  if (meta.tower) {
    /* 大厦高耸 */
    drawRoof(rc, meta.tower.x * TILE - 4, meta.tower.y * TILE - 26, TILE * 3 + 8, TILE * 2 + 26, '#2c3e5c', false);
    /* 玻璃窗格 */
    rc.fillStyle = 'rgba(255,210,122,0.5)';
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) rc.fillRect(meta.tower.x * TILE + 2 + j * TILE + 1, meta.tower.y * TILE - 24 + i * 6, TILE - 3, 3);
  }

  return {
    w, h, TILE,
    ground: Texture.from(groundCv),
    object: Texture.from(objectCv),
    roof: Texture.from(roofCv),
    roofRect: { x: 0, y: 0, w: W, h: H },   // 屋顶层整层，alpha 由角色位置控制
    walk: parsed.walk,
    triggers: parsed.triggers
  };
}

/* 出租车像素图（供松山地图显示） */
export function drawTaxiSprite() {
  const cv = document.createElement('canvas');
  cv.width = 26; cv.height = 14;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.fillStyle = '#e8a23a';
  c.fillRect(1, 4, 24, 6);
  c.fillRect(4, 1, 16, 4);
  c.fillStyle = '#5c8cc0';
  c.fillRect(6, 3, 10, 3);
  c.fillStyle = '#2b2b2b';
  c.fillRect(3, 9, 5, 4);
  c.fillRect(18, 9, 5, 4);
  c.fillStyle = '#f0c75e';
  c.fillRect(10, 5, 5, 2);
  return cv;
}

/* 俯视火车像素图（车体横向长条，比人物大；人物站在车顶上） */
export function drawTrainSprite() {
  const cv = document.createElement('canvas');
  cv.width = 30; cv.height = 14;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  /* 车体 */
  c.fillStyle = '#b02f2f';
  c.fillRect(1, 2, 28, 10);
  c.strokeStyle = '#6a1616';
  c.lineWidth = 2;
  c.strokeRect(2, 3, 26, 8);
  /* 车顶细节：通风口 + 车灯 */
  c.fillStyle = '#8a2020';
  c.fillRect(5, 5, 5, 3);
  c.fillRect(19, 5, 6, 3);
  c.fillStyle = '#f0c75e';
  c.fillRect(2, 5, 2, 2);
  c.fillRect(26, 5, 2, 2);
  /* 车轮（车底两侧） */
  c.fillStyle = '#222222';
  c.fillRect(3, 12, 5, 2);
  c.fillRect(13, 12, 5, 2);
  c.fillRect(22, 12, 5, 2);
  c.fillRect(3, 0, 5, 2);
  c.fillRect(13, 0, 5, 2);
  c.fillRect(22, 0, 5, 2);
  return cv;
}
