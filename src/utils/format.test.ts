import { formatCalendarDate, formatMonthDay } from "./format";

// link-detail 상단의 "출처 · 저장일" 표시 — 항상 절대 날짜(YYYY.MM.DD), 상대 표현 없음.
describe("formatCalendarDate", () => {
  test("ISO 8601 문자열을 YYYY.MM.DD 로 바꾼다", () => {
    expect(formatCalendarDate("2026-06-19T00:00:00.000Z")).toBe("2026.06.19");
  });

  test("UTC 로는 전날인 KST 새벽 시각도 기기 타임존 날짜로 보여준다", () => {
    // 2027-01-01 00:30 KST
    expect(formatCalendarDate("2026-12-31T15:30:00.000Z")).toBe("2027.01.01");
  });
});

describe("formatMonthDay", () => {
  test("연도를 빼고 월·일만 보여준다", () => {
    expect(formatMonthDay("2026-08-10T00:00:00.000Z")).toBe("8월 10일");
  });

  test("한 자리 월·일은 0 을 붙이지 않는다", () => {
    expect(formatMonthDay("2026-01-05T00:00:00.000Z")).toBe("1월 5일");
  });

  test("UTC 로는 전날인 KST 새벽 시각도 기기 타임존 날짜로 보여준다", () => {
    // 2026-09-12 08:00 KST
    expect(formatMonthDay("2026-09-11T23:00:00.000Z")).toBe("9월 12일");
  });
});
