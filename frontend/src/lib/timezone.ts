export const APP_TIMEZONE = 'Asia/Ho_Chi_Minh';

export function getTodayHoChiMinh(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function formatDateVi(isoDate: string | null): string {
  if (!isoDate) return 'Chưa công bố';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: APP_TIMEZONE,
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(dt);
}

export function formatShortDateVi(isoDate: string | null): string {
  if (!isoDate) return 'Chưa công bố';
  const [, m, d] = isoDate.split('-');
  return `${d}/${m}`;
}

export function getWeekDatesFrom(anchorIso: string): string[] {
  const [y, m, d] = anchorIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(dt.getTime() + diffToMon * 86400000);
  return Array.from({ length: 7 }, (_, i) => {
    const cur = new Date(mon.getTime() + i * 86400000);
    return cur.toISOString().slice(0, 10);
  });
}
