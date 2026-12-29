// Pure rules, no browser APIs, so they can be tested with node.
export const MIN = 60_000;
export const SHELF_LIFE = { formula: 120 * MIN, pumped: 240 * MIN };
export const SOON = 30 * MIN;

export function bottleState(bottle, now) {
  const left = bottle.ts + SHELF_LIFE[bottle.type] - now;
  return { left, level: left <= 0 ? 'expired' : left <= SOON ? 'soon' : 'ok' };
}

// Each feed from a bottle is its own 'drink' item, so two phones cannot overwrite
// each other's feeds. bottle.ml holds totals saved before drinks existed.
export function drunk(bottle, items) {
  return items
    .filter((i) => i.type === 'drink' && i.bottleId === bottle.id && !i.deleted)
    .reduce((sum, i) => sum + i.ml, bottle.ml || 0);
}

// null when the bottle's size was not entered.
export function remaining(bottle, items) {
  return bottle.size ? Math.max(0, bottle.size - drunk(bottle, items)) : null;
}

export function duration(ms) {
  const mins = Math.max(0, Math.floor(ms / MIN));
  return mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

// Latest breast feed or bottle feed, or 0 if there is none.
export function lastFeed(items) {
  const times = items
    .filter((i) => !i.deleted)
    .map((i) => {
      if (i.type === 'feed' || i.type === 'drink') return i.ts;
      // Bottles saved before drinks existed: the finish time is the closest we have.
      return (i.type === 'pumped' || i.type === 'formula') && i.ml ? i.end : 0;
    });
  return Math.max(0, ...times);
}

// Totals for the items of one day. Sleep counts on the day it started.
export function daySummary(dayItems) {
  const of = (type) => dayItems.filter((i) => i.type === type && !i.deleted);
  // Bottles saved before drinks existed carry their own ml.
  const feeds = [...of('drink'), ...[...of('pumped'), ...of('formula')].filter((b) => b.ml)];
  const ml = (milk) => feeds.filter((f) => (f.milk || f.type) === milk).reduce((sum, f) => sum + f.ml, 0);
  return {
    pumped: ml('pumped'),
    formula: ml('formula'),
    bottleFeeds: feeds.length,
    breastFeeds: of('feed').length,
    poops: of('poop').length,
    pees: of('pee').length,
    sleep: of('sleep').reduce((sum, s) => sum + (s.end ? s.end - s.ts : 0), 0),
    medicines: of('medicine').map((m) => m.name || 'unnamed'),
  };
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
