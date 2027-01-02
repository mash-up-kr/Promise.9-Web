import { dayjs } from "@/lib/dayjs";

/**
 * 절대 날짜(`YYYY.MM.DD`) 표시 — 상대 표현 없음.
 *
 * @example
 * formatCalendarDate("2026-06-19T00:00:00.000Z"); // "2026.06.19"
 */
export function formatCalendarDate(date: string): string {
  return dayjs(date).format("YYYY.MM.DD");
}

/**
 * 연도 없이 월·일만 — 알림 날짜 배지처럼 가까운 날짜를 짧게 보여줄 때 쓴다.
 *
 * @example
 * formatMonthDay("2026-08-10T00:00:00.000Z"); // "8월 10일"
 */
export function formatMonthDay(date: string): string {
  return dayjs(date).format("M월 D일");
}
