const DAY_MS = 86_400_000;
const monthFormat = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });
const dayFormat = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
const isoDay = (date) => date.toISOString().slice(0, 10);

export function getRadioInsightsPeriod(period, year, now = new Date()) {
  if (period === 'year') return { year };

  const end_date = isoDay(now);
  return {
    year: Number(end_date.slice(0, 4)),
    start_date: isoDay(new Date(now.getTime() - (period - 1) * DAY_MS)),
    end_date,
  };
}

export function getRadioRetrospectivePeriod(year) {
  return { year, start_date: `${year}-01-01`, end_date: `${year}-11-30` };
}

export function getRadioInsightsBuckets(daily, period, now = new Date()) {
  const monthly = !period.start_date;
  const buckets = new Map();
  if (monthly) {
    const currentYear = now.getUTCFullYear();
    const count = period.year < currentYear ? 12 : now.getUTCMonth() + 1;
    for (let month = 0; month < count; month += 1) {
      const date = new Date(Date.UTC(period.year, month));
      const name = monthFormat.format(date);
      buckets.set(isoDay(date).slice(0, 7), { label: name.slice(0, 3), name, value: 0 });
    }
  } else {
    const end = Date.parse(period.end_date);
    for (let day = Date.parse(period.start_date); day <= end; day += DAY_MS) {
      const date = new Date(day);
      const name = dayFormat.format(date);
      buckets.set(isoDay(date), { label: name, name, value: 0 });
    }
  }

  for (const row of daily) {
    const key = monthly ? row.event_date.slice(0, 7) : row.event_date;
    const bucket = buckets.get(key);
    if (bucket) bucket.value += Number(row.listened_ms) || 0;
  }
  return Array.from(buckets, ([key, bucket]) => ({ key, ...bucket }));
}
