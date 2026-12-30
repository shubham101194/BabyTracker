import { openStore, shared } from './store.js';
import { bottleState, drunk, remaining, daySummary, lastFeed, duration, dueMedicines, SHELF_LIFE } from './logic.js';
import { $, el } from './ui.js';
import { dayString, age } from './dates.js';
import { setupVaccines } from './vaccines.js';
import { setupPhotos } from './photos.js';

const NAMES = { sleep: '😴 Sleep', poop: '💩 Poop', pee: '💧 Pee', feed: '🤱 Feed', medicine: '💊 Medicine', pumped: '🥛 Pumped milk', formula: '🍼 Formula milk', drink: 'Fed from bottle' };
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
const getProfile = () => items.find((i) => i.id === 'profile') || {};
const getDob = () => getProfile().dob || '';
// Name and birth date share one item, so a change to one must keep the other.
const saveProfile = (change) => save({ ...getProfile(), ...change, id: 'profile', type: 'profile', ts: Date.now() });
const live = () => items.filter((i) => !i.deleted);
const openSleep = () => live().find((i) => i.type === 'sleep' && !i.end);
const save = (item) => store.save(item);
const vaccines = setupVaccines({ getItems: () => items, save, getDob, openPage: (name) => openPage(name) });
const photos = setupPhotos({ getStore: () => store, getDob });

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
      const current = () => items.find((i) => i.id === bottle.id);
      const title = el('span');
      const timer = el('span');
      const size = el('input', { type: 'number', inputMode: 'numeric', min: 0, max: 500, placeholder: 'ml in bottle' });
      size.onchange = () => {
        const next = { ...current(), size: Number(size.value) || 0 };
        const total = drunk(next, items);
        if (next.size && next.size < total) {
          size.value = current().size || '';
          return alert(`${total} ml has already been drunk from this bottle.`);
        }
        save(next.size && next.size === total ? { ...next, end: Date.now() } : next);
      };
      const left = el('span', { className: 'left' });
      const ml = el('input', { type: 'number', inputMode: 'numeric', min: 0, max: 500, placeholder: 'ml drunk' });
      const fed = el('button', { textContent: 'Fed', onclick: () => {
        const amount = Number(ml.value);
        if (!(amount > 0)) return ml.focus();
        const before = current();
        const rest = remaining(before, items);
        if (rest !== null && amount > rest) return alert(`Only ${rest} ml left in this bottle.`);
        ml.value = '';
        const drink = addDrink(before, amount);
        const empty = amount === rest;
        if (empty) save({ ...before, end: Date.now() });
        toast(empty ? `Fed ${amount} ml. Bottle finished` : `Fed ${amount} ml saved`, () => {
          save({ ...drink, deleted: true });
          if (empty) save(before);
        });
      } });
      const done = el('button', { className: 'primary', textContent: 'Finish', onclick: () => askFinish(bottle.id, ml.value) });
      const node = el('div', {}, el('div', { className: 'head' }, title, timer),
        el('div', { className: 'row amounts' }, size, left), el('div', { className: 'row' }, ml, fed, done));
      card = { node, title, timer, size, left };
      cards.set(bottle.id, card);
      $('#bottles').append(node);
    }
    const { left, level } = bottleState(bottle, now);
    card.node.className = `card ${level}`;
    card.title.textContent = `${NAMES[bottle.type]} · ${clock(bottle.ts)}`;
    card.timer.textContent = level === 'expired' ? 'EXPIRED – discard' : `${duration(left)} left`;
    if (document.activeElement !== card.size) card.size.value = bottle.size || '';
    const rest = remaining(bottle, items);
    const total = drunk(bottle, items);
    card.left.textContent = rest !== null ? `${rest} ml left` : total ? `${total} ml drunk` : '';
  }
}

function addDrink(bottle, ml) {
  const drink = { id: newId(), type: 'drink', ts: Date.now(), bottleId: bottle.id, milk: bottle.type, ml };
  save(drink);
  return drink;
}

function askFinish(id, ml) {
  $('#finish-ml').value = ml;
  // The browser blocks Finish and shows a message if more than what is left is entered.
  $('#finish-ml').max = remaining(items.find((i) => i.id === id), items) ?? 500;
  $('#finish form').onsubmit = (e) => {
    const bottle = items.find((i) => i.id === id);
    if (e.submitter.value !== 'ok' || !bottle || bottle.end) return;
    const amount = Number($('#finish-ml').value);
    const drink = amount > 0 ? addDrink(bottle, amount) : null;
    save({ ...bottle, end: Date.now() });
    const total = drunk(bottle, items.filter((i) => i.id !== drink?.id)) + (drink ? drink.ml : 0);
    toast(total ? `Finished: ${total} ml drunk` : 'Finished: discarded', () => {
      save(bottle);
      if (drink) save({ ...drink, deleted: true });
    });
  };
  $('#finish').showModal();
}

function describe(i) {
  if (i.type === 'sleep') return i.end ? `${clock(i.ts)} – ${clock(i.end)} (${duration(i.end - i.ts)})` : `${clock(i.ts)} – sleeping`;
  if (i.type === 'drink') return `${clock(i.ts)} · ${i.ml} ml`;
  if (SHELF_LIFE[i.type]) {
    const total = drunk(i, items);
    const size = i.size ? ` of ${i.size}` : '';
    if (!i.end) return `${clock(i.ts)} · open · ${total}${size} ml drunk`;
    return `${clock(i.ts)} – ${clock(i.end)} · ${total ? `${total}${size} ml drunk` : 'discarded'}`;
  }
  return clock(i.ts) + (i.name ? ` · ${i.name}` : '');
}

// Days the user has opened or closed by hand; otherwise only today is open.
const openDays = new Map();
let printing = false;

function summaryBox(dayItems) {
  const t = daySummary(dayItems);
  const lines = [
    `Milk drunk from bottles: ${t.pumped + t.formula} ml (pumped ${t.pumped}, formula ${t.formula})`,
    `Feeds: ${t.bottleFeeds + t.breastFeeds} (bottle ${t.bottleFeeds}, breast ${t.breastFeeds})`,
    `Poops: ${t.poops} · Pees: ${t.pees}`,
    `Sleep: ${duration(t.sleep)}`,
    `Medicines: ${t.medicines.join(', ') || 'none'}`,
  ];
  return el('div', { className: 'summary' }, ...lines.map((textContent) => el('div', { textContent })));
}

function renderRecords() {
  const list = $('#list');
  list.replaceChildren();
  const days = new Map();
  for (const i of live().filter((i) => NAMES[i.type]).sort((a, b) => b.ts - a.ts)) {
    const day = new Date(i.ts).toDateString();
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(i);
  }
  for (const [day, dayItems] of days) {
    const box = el('details', { open: printing || (openDays.get(day) ?? day === new Date().toDateString()) });
    const heading = el('summary', { textContent: day, onclick: () => openDays.set(day, !box.open) });
    box.append(heading, summaryBox(dayItems));
    for (const i of dayItems) {
      const remove = el('button', {
        textContent: '🗑', ariaLabel: 'Delete',
        onclick: () => confirm('Delete this record?') && save({ ...i, deleted: true }),
      });
      const name = i.type === 'drink' ? `↳ Fed ${i.milk}` : NAMES[i.type];
      const change = el('button', { textContent: '✏️', ariaLabel: 'Edit time', onclick: () => askEdit(i.id) });
      box.append(el('div', { className: 'item' }, el('span', { textContent: `${name}  ${describe(i)}` }),
        el('div', { className: 'actions' }, change, remove)));
    }
    list.append(box);
  }
  if (!days.size) list.append(el('p', { textContent: 'No records yet.' }));
}

// datetime-local inputs use local time without a zone.
const toInput = (ts) => new Date(ts - new Date(ts).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function askEdit(id) {
  const item = items.find((i) => i.id === id);
  const start = $('#edit-start');
  const end = $('#edit-end');
  start.value = toInput(item.ts);
  end.value = item.end ? toInput(item.end) : '';
  start.max = end.max = toInput(Date.now());
  end.required = !!item.end;
  $('#edit-end-row').hidden = !item.end;
  $('#edit form').onsubmit = (e) => {
    if (e.submitter.value !== 'ok') return;
    // An untouched field keeps its exact time, seconds included.
    const read = (input, old) => (input.value === toInput(old) ? old : new Date(input.value).getTime());
    const next = { ...item, ts: read(start, item.ts) };
    if (item.end) next.end = read(end, item.end);
    if (next.end && next.end < next.ts) return alert('The end time cannot be before the start.');
    save(next);
  };
  $('#edit').showModal();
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
  const years = age(getDob(), dayString(new Date(now)));
  $('#baby').textContent = getProfile().name || 'Baby Tracker';
  $('#age').textContent = years ? `· ${years}` : '';
  $('#alerts').replaceChildren(...vaccines.alerts(), ...dueMedicines(items, now).map((p) =>
    el('div', { className: 'alert' }, el('span', { textContent: `💊 ${p.name} due (${p.time})` }),
      el('button', { textContent: 'Given', onclick: () => log('medicine', { name: p.name, planId: p.id }) }))));
  const ago = (label, latest) => (latest ? `${label} ${duration(now - latest)} ago` : '');
  const latestOf = (type) => Math.max(0, ...live().filter((i) => i.type === type).map((i) => i.ts));
  $('#last').textContent = [ago('Feed', lastFeed(items)), ago('Poop', latestOf('poop')), ago('Pee', latestOf('pee'))].filter(Boolean).join(' · ');
}

function render() {
  renderHome();
  renderRecords();
  renderPlans();
  vaccines.render();
  if (document.activeElement !== $('#dob')) $('#dob').value = getDob();
  if (document.activeElement !== $('#baby-name')) $('#baby-name').value = getProfile().name || '';
}

function openPage(name) {
  printing = false;
  renderRecords();
  for (const m of document.querySelectorAll('main')) m.hidden = m.id !== name;
  if (name === 'photos') photos.open();
  delete document.body.dataset.print;
  for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('active', b.dataset.open === name);
  scrollTo(0, 0);
}
for (const b of document.querySelectorAll('[data-open]')) b.onclick = () => openPage(b.dataset.open);

openPage('home');

$('#dob').max = dayString(new Date());
$('#dob').onchange = () => saveProfile({ dob: $('#dob').value });
$('#baby-name').onchange = () => saveProfile({ name: $('#baby-name').value.trim() });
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

// The phone's print screen offers "Save as PDF"; style.css has the print layout.
// Export lives in Settings, so data-print tells style.css which page to print.
// Every day is opened first, because closed days would be left out of the PDF.
$('#export').onclick = () => {
  document.body.dataset.print = 'records';
  printing = true;
  renderRecords();
  window.print();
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
