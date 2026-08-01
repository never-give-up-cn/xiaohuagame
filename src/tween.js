/* 轻量补间库：驱动骨骼动画 / 特效 / 战斗演出 */
export const easings = {
  linear: t => t,
  easeOut: t => 1 - Math.pow(1 - t, 3),
  easeInOut: t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  easeOutBack: t => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2),
  easeOutElastic: t => (t === 0 || t === 1) ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI) / 3) + 1
};

const active = new Set();

export function tween(obj, props, dur, opts = {}) {
  const tw = {
    obj, dur: dur / 1000,
    onDone: opts.onDone || null,
    ease: easings[opts.ease] || easings.linear,
    t: 0, from: {}, props, done: false
  };
  for (const k in props) tw.from[k] = obj[k];
  active.add(tw);
  return tw;
}

/* main 的 ticker 每帧调用：deltaMS 为毫秒 */
export function updateTweens(deltaMS) {
  if (active.size === 0) return;
  const elapsed = deltaMS / 1000;
  [...active].forEach(tw => {
    tw.t = Math.min(1, tw.t + elapsed / tw.dur);
    const e = tw.ease(tw.t);
    for (const k in tw.props) tw.obj[k] = tw.from[k] + (tw.props[k] - tw.from[k]) * e;
    if (tw.t >= 1) {
      active.delete(tw);
      if (tw.onDone) tw.onDone();
    }
  });
}

export function killTweens() { active.clear(); }
