import { addDays, addMonths } from './dates.js';

// From the hospital's package sheet. No personal dates here: they are worked out
// from the birth date and the first visit date entered in the app.
// firstVisit + n days, or birth date + n months.
const WEEKS = [0, 28, 56];
const BY_MONTH = [
  [6, ['Fluarix Tetra (flu) 1']],
  [7, ['Zyvac TCV', 'Fluarix Tetra (flu) 2']],
  [9, ['Bivalent oral polio', 'Tresivac 1']],
  [12, ['Havrix A 1', 'Prevenar-13 booster']],
  [15, ['Tresivac 2', 'Variped 1']],
  [18, ['Pentaxim', 'Havrix A 2']],
  [21, ['Variped 2', 'Menactra'], 24],
  [24, ['Fluarix Tetra (flu) yearly']],
];

export function buildSchedule(dob, firstVisit) {
  const list = [];
  const add = (name, due, until) => list.push({
    id: `vac-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, type: 'vaccine', name, due, ...(until && { until }),
  });
  WEEKS.forEach((days, dose) => {
    for (const name of ['Hexaxim', 'Rotateq', 'Prevenar-13']) add(`${name} ${dose + 1}`, addDays(firstVisit, days));
  });
  for (const [month, names, untilMonth] of BY_MONTH) {
    for (const name of names) add(name, addMonths(dob, month), untilMonth && addMonths(dob, untilMonth));
  }
  return list;
}

// done, overdue, due (today or inside its window), soon (2 days before) or later.
export function vaccineStatus(v, today) {
  if (v.given) return 'done';
  if (today > (v.until || v.due)) return 'overdue';
  if (today >= v.due) return 'due';
  return today >= addDays(v.due, -2) ? 'soon' : 'later';
}
