/* =====================================================
   像素绘制（纯 canvas，无外部依赖）
   - 16x24 像素小精灵（四向行走帧）
   - 俯视火车 / 小汽车像素图
===================================================== */
export const TILE = 40;   // 世界 tile 像素尺寸（与参考 demo 一致）

/* 确定性伪随机 */
function hash2(x, y, seed = 0) {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/* ---- 16x24 像素小精灵（返回 canvas） ---- */
export function drawPixelChar(cfg, dir, frame) {
  const cv = document.createElement('canvas');
  cv.width = 16; cv.height = 24;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;

  const SK = cfg.skin, HR = cfg.hair, SH = cfg.shirt, PN = cfg.pants;
  const walk = frame % 2 === 1;
  const lift = walk ? 2 : 0;
  const swing = walk ? 1 : 0;

  c.fillStyle = PN;
  if (dir === 'side') {
    c.fillRect(5, 19 - (walk ? 2 : 0), 3, 5);
    c.fillRect(9, 19 - (walk ? 0 : 2), 3, 5);
  } else {
    c.fillRect(5, 19 - (frame === 1 ? lift : 0), 2, 5 - (frame === 1 ? lift : 0));
    c.fillRect(9, 19 - (frame === 0 ? lift : 0), 2, 5 - (frame === 0 ? lift : 0));
  }
  c.fillStyle = '#2b2b2b';
  c.fillRect(4, 23, 3, 1);
  c.fillRect(9, 23, 3, 1);

  c.fillStyle = SH;
  if (dir === 'side') c.fillRect(4, 11, 8, 8);
  else c.fillRect(3, 10, 10, 9);
  c.fillStyle = '#3a3a3a';
  c.fillRect(dir === 'side' ? 4 : 3, 17, dir === 'side' ? 8 : 10, 2);
  c.fillStyle = SH;
  if (dir === 'side') {
    c.fillRect(2, 11, 2, 7 - swing);
    c.fillRect(12, 11, 2, 7 - (swing ? 0 : 1));
  } else {
    c.fillRect(3, 10 + (frame === 1 ? swing : 0), 2, 7);
    c.fillRect(11, 10 + (frame === 0 ? swing : 0), 2, 7);
  }
  c.fillStyle = SK;
  if (dir === 'side') { c.fillRect(2, 18 - swing, 2, 1); c.fillRect(12, 17, 2, 1); }
  else { c.fillRect(3, 17, 2, 1); c.fillRect(11, 17, 2, 1); }

  c.fillStyle = SK;
  c.fillRect(4, 2, 8, 7);
  c.fillStyle = HR;
  c.fillRect(3, 0, 10, 3);
  c.fillRect(3, 1, 2, 3);
  c.fillRect(11, 1, 2, 3);
  c.fillRect(dir === 'up' ? 3 : 4, 4, dir === 'up' ? 10 : 8, dir === 'up' ? 3 : 1);
  if (cfg.bandana) {
    c.fillStyle = '#5a4a3a';
    c.fillRect(3, 2, 10, 2);
    c.fillRect(12, 2, 2, 3);
  }
  if (dir !== 'up') {
    c.fillStyle = '#1a1a1a';
    if (dir === 'side') c.fillRect(7, 4, 2, 2);
    else { c.fillRect(5, 4, 2, 2); c.fillRect(9, 4, 2, 2); }
    c.fillStyle = '#a05a4a';
    c.fillRect(dir === 'side' ? 7 : 7, 7, 2, 1);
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

/* 预生成角色的动画帧（纯 canvas 数组） */
export function getCharFrames(cfg) {
  const frames = {};
  ['down', 'up', 'side'].forEach(dir => {
    frames[dir] = [0, 1, 0, 2].map(f => drawPixelChar(cfg, dir, f));
  });
  return frames;
}

/* ---- 俯视火车 ---- */
export function drawTrainSprite() {
  const cv = document.createElement('canvas');
  cv.width = 30; cv.height = 14;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.fillStyle = '#2b5890';
  c.fillRect(1, 2, 28, 10);
  c.strokeStyle = '#1a3558';
  c.lineWidth = 2;
  c.strokeRect(2, 3, 26, 8);
  c.fillStyle = '#88b8e8';
  for (let i = -2; i <= 2; i++) c.fillRect(i * 6 + 11, 4, 5, 4);
  c.fillStyle = '#222';
  c.fillRect(3, 12, 5, 2);
  c.fillRect(13, 12, 5, 2);
  c.fillRect(22, 12, 5, 2);
  c.fillRect(3, 0, 5, 2);
  c.fillRect(13, 0, 5, 2);
  c.fillRect(22, 0, 5, 2);
  return cv;
}

/* ---- 俯视小汽车 ---- */
export function drawCarSprite() {
  const cv = document.createElement('canvas');
  cv.width = 26; cv.height = 13;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.fillStyle = '#c42828';
  c.fillRect(1, 3, 24, 7);
  c.fillRect(5, 0, 16, 4);
  c.strokeStyle = '#8a1818';
  c.lineWidth = 2;
  c.strokeRect(1, 3, 24, 7);
  c.fillStyle = '#a8d8ff';
  c.fillRect(7, 2, 12, 4);
  c.fillStyle = '#222';
  c.fillRect(2, 9, 5, 3);
  c.fillRect(19, 9, 5, 3);
  c.fillStyle = '#f0c75e';
  c.fillRect(1, 4, 2, 2);
  c.fillRect(23, 4, 2, 2);
  return cv;
}

export { hash2 };
