export const APP_TIMEZONE = 'Asia/Ho_Chi_Minh';

export function getTodayHoChiMinh(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}
