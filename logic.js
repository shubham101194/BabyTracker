// Pure rules, no browser APIs, so they can be tested with node.
export const MIN = 60_000;
export const SHELF_LIFE = { formula: 120 * MIN, pumped: 240 * MIN };
export const SOON = 30 * MIN;

export function bottleState(bottle, now) {
  const left = bottle.ts + SHELF_LIFE[bottle.type] - now;
  return { left, level: left <= 0 ? 'expired' : left <= SOON ? 'soon' : 'ok' };
}

// Empty ml means nothing was consumed, so the milk counts as discarded.
export function finishBottle(bottle, ml, now) {
  const amount = Number(ml) > 0 ? Number(ml) : 0;
  return { ...bottle, end: now, ml: amount };
}

export function duration(ms) {
  const mins = Math.max(0, Math.floor(ms / MIN));
  return mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

// A reminder is due once its time has passed today and that medicine has not been
// logged for it. A dose given up to an hour early counts.
export function dueMedicines(items, now) {
  const given = items.filter((i) => i.type === 'medicine' && !i.deleted);
  return items.filter((p) => {
    if (p.type !== 'plan' || p.deleted) return false;
    const [h, m] = p.time.split(':').map(Number);
    const due = new Date(now).setHours(h, m, 0, 0);
    return now >= due && p.ts <= due && !given.some((g) => g.planId === p.id && g.ts >= due - 60 * MIN);
  });
}
