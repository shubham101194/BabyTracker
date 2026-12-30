import { $, el, niceDate } from './ui.js';
import { dayString, addDays } from './dates.js';
import { buildSchedule, vaccineStatus } from './schedule.js';

const LABEL = { done: 'Done', overdue: 'Overdue', due: 'Due now', soon: 'Due soon', later: '' };

export function setupVaccines({ getItems, save, getDob, openPage }) {
  const all = () => getItems().filter((i) => i.type === 'vaccine' && !i.deleted)
    .sort((a, b) => a.due.localeCompare(b.due) || a.name.localeCompare(b.name));
  const today = () => dayString(new Date());

  function markDone(v) {
    $('#given-title').textContent = v.name;
    $('#given-date').value = $('#given-date').max = today();
    $('#given form').onsubmit = (e) => {
      if (e.submitter.value === 'ok') save({ ...v, given: $('#given-date').value });
    };
    $('#given').showModal();
  }

  function edit(v) {
    $('#vac-title').textContent = v ? 'Edit vaccine' : 'Add vaccine';
    $('#vac-name').value = v?.name ?? '';
    $('#vac-due').value = v?.due ?? '';
    $('#vac form').onsubmit = (e) => {
      if (e.submitter.value !== 'ok') return;
      const next = { ...(v ?? { id: crypto.randomUUID(), type: 'vaccine' }), name: $('#vac-name').value.trim(), due: $('#vac-due').value };
      // A moved date replaces the original window.
      if (v && next.due !== v.due) delete next.until;
      save(next);
      openPage('vaccines');
    };
    $('#vac').showModal();
  }

  function row(v) {
    const status = vaccineStatus(v, today());
    const when = v.given ? `Given ${niceDate(v.given)}` : `Due ${niceDate(v.due)}${v.until ? ` – ${niceDate(v.until)}` : ''}`;
    const button = (textContent, ariaLabel, onclick, className = '') => el('button', { textContent, ariaLabel, title: ariaLabel, onclick, className });
    const toggle = v.given
      ? button('↩', 'Undo done', () => { const next = { ...v }; delete next.given; save(next); })
      : button('✓', 'Mark done', () => markDone(v), 'primary');
    return el('div', { className: `card vac ${status}` },
      el('div', { className: 'head' }, el('span', { textContent: v.name }),
        el('div', { className: 'actions' }, toggle,
          button('✏️', 'Edit', () => edit(v)),
          button('🗑', 'Remove', () => confirm(`Remove ${v.name}?`) && save({ ...v, deleted: true })))),
      el('div', { className: 'hint', textContent: [when, LABEL[status]].filter(Boolean).join(' · ') }));
  }

  $('#vac-add').onclick = () => edit();
  $('#vac-export').onclick = () => {
    document.body.dataset.print = 'vaccines';
    window.print();
  };
  $('#vac-load').onsubmit = (e) => {
    e.preventDefault();
    for (const v of buildSchedule(getDob(), $('#vac-first').value)) save({ ...v, ts: Date.now() });
  };

  return {
    render() {
      const list = all();
      const dob = getDob();
      $('#vac-nodob').hidden = !!(dob || list.length);
      $('#vac-load').hidden = !dob || list.length > 0;
      if (dob && !$('#vac-first').value) $('#vac-first').value = addDays(dob, 42);
      $('#vac-list').replaceChildren(...list.map(row));
      // Plain list that only appears in the PDF.
      $('#vac-print').replaceChildren(el('h2', { textContent: 'Vaccinations' }), ...list.map((v) =>
        el('div', { className: 'item', textContent: `${v.name} - ${v.given ? `Done on ${niceDate(v.given)}` : `Due on ${niceDate(v.due)}`}` })));
    },
    // One banner per due date, on the home page.
    alerts() {
      const byDate = new Map();
      for (const v of all()) {
        const status = vaccineStatus(v, today());
        if (status === 'done' || status === 'later') continue;
        if (!byDate.has(v.due)) byDate.set(v.due, { status, names: [] });
        byDate.get(v.due).names.push(v.name);
      }
      return [...byDate].map(([due, { status, names }]) =>
        el('div', { className: 'alert' },
          el('span', { textContent: `💉 ${status === 'overdue' ? 'Overdue' : 'Vaccine due'} ${niceDate(due)}: ${names.join(', ')}` }),
          el('button', { textContent: 'View', onclick: () => openPage('vaccines') })));
    },
  };
}
