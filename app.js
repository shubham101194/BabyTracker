import { openStore, shared } from './store.js';
import { bottleState, finishBottle, duration, dueMedicines, SHELF_LIFE } from './logic.js';

const $ = (s) => document.querySelector(s);
const NAMES = { sleep: '😴 Sleep', poop: '💩 Poop', feed: '🤱 Feed', medicine: '💊 Medicine', pumped: '🥛 Pumped milk', formula: '🍼 Formula milk' };
const newId = () => crypto.randomUUID();
const clock = (ts) => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

// Family code: from the shared link (#f=...), else remembered, else new.
const VALID = /^[A-Za-z0-9-]{32,64}$/;
const fromText = (t) => (t.includes('#f=') ? t.split('#f=')[1] : t).trim();
let code = fromText(location.hash.startsWith('#f=') ? location.hash : '');
if (!VALID.test(code)) code = localStorage.getItem('family') || newId();
localStorage.setItem('family', code);
if (location.hash) history.replaceState(null, '', location.pathname);

let items = [];
let store;
const live = () => items.filter((i) => !i.deleted);
const openSleep = () => live().find((i) => i.type === 'sleep' && !i.end);
const save = (item) => store.save(item);

let toastTimer;
function toast(text, undo) {
  $('#toast span').textContent = text;
  $('#toast button').onclick = () => { undo(); $('#toast').hidden = true; };
  $('#toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('#toast').hidden = true), 6000);
}

function log(type, extra = {}) {
  const item = { id: newId(), type, ts: Date.now(), ...extra };
  save(item);
  toast(`${NAMES[type]} saved ${clock(item.ts)}`, () => save({ ...item, deleted: true }));
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

// Bottle cards are kept between renders so a half-typed ml value is not lost.
const cards = new Map();
function renderBottles(now) {
  const open = live().filter((i) => SHELF_LIFE[i.type] && !i.end).sort((a, b) => a.ts - b.ts);
  for (const [id, card] of cards) {
    if (!open.some((b) => b.id === id)) { card.node.remove(); cards.delete(id); }
  }
  for (const bottle of open) {
    let card = cards.get(bottle.id);
    if (!card) {
      const title = el('span');
      const timer = el('span');
      const ml = el('input', { type: 'number', inputMode: 'numeric', min: 0, max: 500, placeholder: 'ml drunk' });
      ml.onchange = () => save({ ...items.find((i) => i.id === bottle.id), ml: Number(ml.value) || 0 });
      const done = el('button', { className: 'primary', textContent: 'Finish', onclick: () => askFinish(bottle.id, ml.value) });
      const node = el('div', {}, el('div', { className: 'head' }, title, timer), el('div', { className: 'row' }, ml, done));
      card = { node, title, timer, ml };
      cards.set(bottle.id, card);
      $('#bottles').append(node);
    }
    const { left, level } = bottleState(bottle, now);
    card.node.className = `card ${level}`;
    card.title.textContent = `${NAMES[bottle.type]} · ${clock(bottle.ts)}`;
    card.timer.textContent = level === 'expired' ? 'EXPIRED – discard' : `${duration(left)} left`;
    if (document.activeElement !== card.ml) card.ml.value = bottle.ml || '';
  }
}

function askFinish(id, ml) {
  $('#finish-ml').value = ml;
  $('#finish form').onsubmit = (e) => {
    const bottle = items.find((i) => i.id === id);
    if (e.submitter.value !== 'ok' || !bottle || bottle.end) return;
    const done = finishBottle(bottle, $('#finish-ml').value, Date.now());
    save(done);
    toast(done.ml ? `Finished: ${done.ml} ml` : 'Finished: discarded', () => save(bottle));
  };
  $('#finish').showModal();
}

function describe(i) {
  if (i.type === 'sleep') return i.end ? `${clock(i.ts)} – ${clock(i.end)} (${duration(i.end - i.ts)})` : `${clock(i.ts)} – sleeping`;
  if (SHELF_LIFE[i.type]) return i.end ? `${clock(i.ts)} – ${clock(i.end)} · ${i.ml ? `${i.ml} ml` : 'discarded'}` : `${clock(i.ts)} · open`;
  return clock(i.ts) + (i.name ? ` · ${i.name}` : '');
}

function renderRecords() {
  const list = $('#list');
  list.replaceChildren();
  let day = '';
  for (const i of live().filter((i) => NAMES[i.type]).sort((a, b) => b.ts - a.ts)) {
    const d = new Date(i.ts).toDateString();
    if (d !== day) list.append(el('h2', { textContent: (day = d) }));
    const remove = el('button', {
      textContent: '🗑', ariaLabel: 'Delete',
      onclick: () => confirm('Delete this record?') && save({ ...i, deleted: true }),
    });
    list.append(el('div', { className: 'item' }, el('span', { textContent: `${NAMES[i.type]}  ${describe(i)}` }), remove));
  }
  if (!day) list.append(el('p', { textContent: 'No records yet.' }));
}

function renderPlans() {
  $('#plans').replaceChildren(...live().filter((i) => i.type === 'plan').sort((a, b) => a.time.localeCompare(b.time)).map((p) =>
    el('li', { className: 'item' }, el('span', { textContent: `${p.time} · ${p.name}` }),
      el('button', { textContent: 'Remove', onclick: () => save({ ...p, deleted: true }) }))));
}

function renderHome() {
  const now = Date.now();
  renderBottles(now);
  const asleep = openSleep();
  $('#b-sleep').textContent = asleep ? `⏰ Woke up (${duration(now - asleep.ts)})` : '😴 Slept';
  $('#alerts').replaceChildren(...dueMedicines(items, now).map((p) =>
    el('div', { className: 'alert' }, el('span', { textContent: `💊 ${p.name} due (${p.time})` }),
      el('button', { textContent: 'Given', onclick: () => log('medicine', { name: p.name, planId: p.id }) }))));
  const ago = (label, type) => {
    const latest = Math.max(0, ...live().filter((i) => i.type === type).map((i) => i.ts));
    return latest ? `${label} ${duration(now - latest)} ago` : '';
  };
  $('#last').textContent = [ago('Feed', 'feed'), ago('Poop', 'poop')].filter(Boolean).join(' · ');
}

function render() {
  renderHome();
  renderRecords();
  renderPlans();
}

for (const b of document.querySelectorAll('[data-open]')) {
  b.onclick = () => {
    for (const m of document.querySelectorAll('main')) m.hidden = m.id !== b.dataset.open;
  };
}
for (const b of document.querySelectorAll('[data-log]')) b.onclick = () => log(b.dataset.log);
for (const b of document.querySelectorAll('[data-bottle]')) b.onclick = () => log(b.dataset.bottle);

$('#b-sleep').onclick = () => {
  const asleep = openSleep();
  if (!asleep) return log('sleep');
  save({ ...asleep, end: Date.now() });
  toast('Woke up saved', () => save(asleep));
};

$('#b-med').onclick = () => {
  const plans = live().filter((i) => i.type === 'plan');
  if (!plans.length) return log('medicine');
  const names = new Map(plans.map((p) => [p.name, p]));
  $('#med-choices').replaceChildren(
    ...[...names.keys()].map((name) => el('button', { value: name, textContent: name })),
    el('button', { value: 'Other', textContent: 'Other' }));
  $('#meds form').onsubmit = (e) => {
    const name = e.submitter.value;
    if (!name) return;
    // Credit the dose to this medicine's due reminder, if it has one.
    const plan = dueMedicines(items, Date.now()).find((p) => p.name === name)
      || plans.filter((p) => p.name === name).find((p) => p.time >= new Date().toTimeString().slice(0, 5));
    log('medicine', { name, ...(plan && { planId: plan.id }) });
  };
  $('#meds').showModal();
};

$('#plan-form').onsubmit = (e) => {
  e.preventDefault();
  save({ id: newId(), type: 'plan', ts: Date.now(), name: $('#plan-name').value.trim(), time: $('#plan-time').value });
  e.target.reset();
};

$('#share-hint').textContent = shared
  ? 'Anyone with this link can see and change the records, so send it only to family.'
  : 'Sharing is off until Firebase is set up (see README).';
$('#copy-link').disabled = !shared;
$('#join-form').hidden = !shared;
$('#copy-link').onclick = async () => {
  const link = `${location.origin}${location.pathname}#f=${code}`;
  try {
    await navigator.clipboard.writeText(link);
    toast('Link copied', () => {});
  } catch {
    prompt('Copy this link', link);
  }
};
$('#join-form').onsubmit = (e) => {
  e.preventDefault();
  const next = fromText($('#join-code').value);
  if (!VALID.test(next)) return alert('That is not a valid family link.');
  localStorage.setItem('family', next);
  location.reload();
};

store = await openStore(code, (next) => { items = next; render(); }, (text) => ($('#sync').textContent = text));
setInterval(renderHome, 15_000);
document.addEventListener('visibilitychange', () => document.hidden || renderHome());
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
