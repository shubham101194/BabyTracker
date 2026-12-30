// Calendar days are 'yyyy-mm-dd' strings in local time, so they compare as text.
const pad = (n) => String(n).padStart(2, '0');
export const dayString = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const parse = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export function addDays(day, n) {
  const date = parse(day);
  date.setDate(date.getDate() + n);
  return dayString(date);
}

// 31 Jan + 1 month is the last day of February, not early March.
export function addMonths(day, n) {
  const date = parse(day);
  const wanted = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + n);
  date.setDate(Math.min(wanted, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
  return dayString(date);
}

// "1 Month 9 Days"; '' if the day is before the birth date.
export function age(dob, day) {
  if (!dob || day < dob) return '';
  let months = 0;
  while (addMonths(dob, months + 1) <= day) months++;
  const days = Math.round((parse(day) - parse(addMonths(dob, months))) / 86_400_000);
  const part = (n, word) => (n ? `${n} ${word}${n === 1 ? '' : 's'}` : '');
  return [part(Math.floor(months / 12), 'Year'), part(months % 12, 'Month'), part(days, 'Day')]
    .filter(Boolean).join(' ') || '0 Days';
}
