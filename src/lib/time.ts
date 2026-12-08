/**
 * デモ内の時刻はタイムゾーンを持たない "YYYY-MM-DDTHH:mm" の文字列で扱う（日本時間のつもり）。
 * 計算は UTC の関数だけで行い、閲覧者の端末のタイムゾーンに左右されないようにしている。
 */
import type { Slot } from "./types";

const WD = ["日", "月", "火", "水", "木", "金", "土"];

export function toDate(s: string): Date {
  const [d, t = "00:00"] = s.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [hh, mm] = t.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, day, hh, mm));
}

const p2 = (n: number) => String(n).padStart(2, "0");

export function fromDate(d: Date): string {
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}T${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
}

export function dateOf(s: string): string {
  return s.slice(0, 10);
}

export function hourOf(s: string): number {
  return Number(s.slice(11, 13));
}

export function addMinutes(s: string, m: number): string {
  return fromDate(new Date(toDate(s).getTime() + m * 60_000));
}

export function addHours(s: string, h: number): string {
  return addMinutes(s, h * 60);
}

export function addDays(date: string, n: number): string {
  return dateOf(fromDate(new Date(toDate(date).getTime() + n * 86_400_000)));
}

export function weekday(date: string): number {
  return toDate(date).getUTCDay();
}

export function wdLabel(date: string): string {
  return WD[weekday(date)];
}

/** 12月10日(木) */
export function dayLabel(date: string): string {
  const d = toDate(date);
  return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日(${WD[d.getUTCDay()]})`;
}

/** 12/10(木) */
export function dayShort(date: string): string {
  const d = toDate(date);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WD[d.getUTCDay()]})`;
}

/** 12月10日(木) 14:20 */
export function dateTimeLabel(s: string): string {
  return `${dayLabel(dateOf(s))} ${s.slice(11, 16)}`;
}

/** 12/10 14:20 */
export function shortDateTime(s: string): string {
  const d = toDate(s);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${s.slice(11, 16)}`;
}

export function timeLabel(s: string): string {
  return s.slice(11, 16);
}

export function slotLabel(slot: Slot): string {
  return `${dayLabel(slot.date)} ${slot.hour}:00`;
}

export function slotKey(slot: Slot): string {
  return `${slot.date}|${slot.hour}`;
}

export function slotStart(slot: Slot): string {
  return `${slot.date}T${p2(slot.hour)}:00`;
}

export function diffMinutes(a: string, b: string): number {
  return Math.round((toDate(b).getTime() - toDate(a).getTime()) / 60_000);
}

/** その週の月曜日 */
export function mondayOf(date: string): string {
  const w = weekday(date);
  return addDays(date, w === 0 ? -6 : 1 - w);
}

/** 時刻 h が [start, end) の静かな時間帯に入るか（日をまたぐ設定にも対応） */
export function inQuiet(h: number, start: number, end: number): boolean {
  if (start === end) return false;
  return start < end ? h >= start && h < end : h >= start || h < end;
}

/** 静かな時間帯が終わる時刻（同じ日か翌日の end:00） */
export function quietEndsAt(now: string, end: number): string {
  const h = hourOf(now);
  const day = h < end ? dateOf(now) : addDays(dateOf(now), 1);
  return `${day}T${p2(end)}:00`;
}
