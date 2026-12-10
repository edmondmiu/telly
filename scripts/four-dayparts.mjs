// TELLY FOUR dayparts, including the optional Friday night comedy block and late film.
// Pure: `friday` / `lateFilm` say whether those pools have items; when not, the normal schedule is unchanged.
// Weekdays are those of the broadcast day (0 = Sunday), so "Friday night" runs to Saturday 06:00.
export const FRIDAY = 5;
export const LATE_FILM_DAYS = [5, 6];

export function fourDayparts({ friday = false, lateFilm = false, cleanDay = ['four-clean', 'comedy', 'scifi-clean'], adult = ['four-all', 'four-extra', 'scifi', 'comedy'], fridayPools = ['four-friday'], filmPools = ['four-latefilm'] } = {}) {
  const dp = (name, start, end, pools, extra = {}) => ({ name, start, end, pools, ...extra });
  const common = { ads: true, fillers: 'pif' };
  const perDay = (d) => {
    const fri = friday && d === FRIDAY;
    const film = lateFilm && LATE_FILM_DAYS.includes(d);
    const parts = [dp('daytime', '06:00', fri ? '20:00' : '21:00', cleanDay, common)];
    if (fri) parts.push(dp('friday night', '20:00', '23:00', fridayPools, common));
    const nightFrom = fri ? '23:00' : '21:00';
    if (film) {
      if (nightFrom === '21:00') parts.push(dp('night', '21:00', '23:00', adult, common));
      parts.push(dp('late film', '23:00', '01:30', filmPools, common));
      parts.push(dp('night', '01:30', '06:00', adult, common));
    } else parts.push(dp('night', nightFrom, '06:00', adult, common));
    return parts;
  };
  // Group weekdays that share a daypart.
  const groups = new Map();
  for (let d = 0; d < 7; d++) for (const p of perDay(d)) {
    const k = JSON.stringify(p);
    if (!groups.has(k)) groups.set(k, { p, days: [] });
    groups.get(k).days.push(d);
  }
  return [...groups.values()].map(({ p, days }) => (days.length === 7 ? p : { ...p, days }));
}
