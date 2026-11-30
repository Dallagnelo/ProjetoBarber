// Datas no fuso da barbearia. "ymd" = "2026-12-14"; minutos = minutos desde 00:00.

export const DEFAULT_TZ = "America/Sao_Paulo";

function parts(date: Date, tz: string) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    second: Number(p.second),
  };
}

function offsetMinutes(date: Date, tz: string) {
  const p = parts(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - date.getTime()) / 60000);
}

export function zonedToUtc(ymd: string, minutes: number, tz: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, minutes);
  const first = guess - offsetMinutes(new Date(guess), tz) * 60000;
  // segunda passada cobre mudancas de horario de verao
  return new Date(guess - offsetMinutes(new Date(first), tz) * 60000);
}

export function ymdInTz(date: Date, tz: string) {
  const p = parts(date, tz);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

export function minutesInTz(date: Date, tz: string) {
  const p = parts(date, tz);
  return p.hour * 60 + p.minute;
}

export function addDays(ymd: string, n: number) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

export function weekday(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function isYmd(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function timeToMinutes(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function minutesToTime(min: number) {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

const WEEKDAY_SHORT = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
export const WEEKDAY_LONG = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
];
const MONTH_SHORT = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
const MONTH_LONG = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

export function weekdayShort(ymd: string) {
  return WEEKDAY_SHORT[weekday(ymd)];
}

export function dayNumber(ymd: string) {
  return Number(ymd.slice(8, 10));
}

export function monthLong(ymd: string) {
  return MONTH_LONG[Number(ymd.slice(5, 7)) - 1];
}

/** "Sábado, 14 de dezembro" */
export function longDate(ymd: string) {
  return `${WEEKDAY_LONG[weekday(ymd)]}, ${dayNumber(ymd)} de ${monthLong(ymd)}`;
}

/** "SÁB 14 DEZ" */
export function shortDate(ymd: string) {
  return `${WEEKDAY_SHORT[weekday(ymd)]} ${dayNumber(ymd)} ${MONTH_SHORT[Number(ymd.slice(5, 7)) - 1]}`;
}

export function formatTime(date: Date, tz: string) {
  return minutesToTime(minutesInTz(date, tz));
}

/** Hora atual (funcao separada para uso em Server Components) */
export function nowMs() {
  return Date.now();
}

/** "DEZ" */
export function monthShort(ymd: string) {
  return MONTH_SHORT[Number(ymd.slice(5, 7)) - 1];
}

/** "Hoje", "Amanhã" ou o dia da semana ("Terça") */
export function dayLabel(ymd: string, todayYmd: string) {
  if (ymd === todayYmd) return "Hoje";
  if (ymd === addDays(todayYmd, 1)) return "Amanhã";
  return WEEKDAY_LONG[weekday(ymd)];
}
