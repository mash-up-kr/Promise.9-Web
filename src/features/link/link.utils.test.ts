import { LINK_PROCESSING } from "./link.constants";
import {
  getDetailRefetchInterval,
  getDomain,
  getProcessingPollInterval,
  getSummaryCardRemainingMs,
  shouldShowAiSummary,
  toCustomTitle,
} from "./link.utils";

const SUMMARY =
  "토스뱅크 인턴이 비회원 가입 전환율을 개선하는 과정에서 실험 설계와 가설 검증의 중요성을 배운 경험을 소개하는 글이에요.";

describe("shouldShowAiSummary", () => {
  test("PENDING 은 요약이 없어도 노출한다", () => {
    expect(shouldShowAiSummary("PENDING", null)).toBe(true);
  });

  test("요약 텍스트가 있으면 노출한다", () => {
    expect(shouldShowAiSummary("SUCCESS", SUMMARY)).toBe(true);
  });

  test("FAILED·빈 요약은 숨긴다", () => {
    expect(shouldShowAiSummary("FAILED", null)).toBe(false);
    expect(shouldShowAiSummary("SUCCESS", "")).toBe(false);
    expect(shouldShowAiSummary("SUCCESS", "   ")).toBe(false);
  });
});

it("도메인 추출 — www 제거, 비 http(s) 는 null", () => {
  expect(getDomain("https://www.bucketplace.com/post/1")).toBe(
    "bucketplace.com",
  );
  expect(getDomain("http://toss.tech")).toBe("toss.tech");
  expect(getDomain("HTTPS://Example.COM/a?b=c")).toBe("example.com");
  expect(getDomain("ftp://x.com")).toBeNull();
  expect(getDomain("not-a-url")).toBeNull();
});

// 상세 응답은 processingStatus 를 직접 주므로 PENDING 인 동안만 다시 조회한다. 다만 서버가
// 상태를 확정하지 못하는 경우를 대비해 저장 시각 상한을 함께 본다.
describe("getDetailRefetchInterval", () => {
  const now = Date.parse("2026-09-08T00:00:00.000Z");
  const justSaved = new Date(now - 10_000).toISOString();
  const longAgo = new Date(now - LINK_PROCESSING.maxWaitMs - 1).toISOString();

  test("방금 저장된 PENDING 이면 저장 시각에 맞는 간격을 돌려준다", () => {
    expect(
      getDetailRefetchInterval(
        { processingStatus: "PENDING", savedAt: justSaved },
        now,
      ),
    ).toBe(getProcessingPollInterval(justSaved, now));
  });

  test.each([
    "SUCCESS",
    "FAILED",
    "NEEDS_REVIEW",
  ] as const)("%s 면 폴링하지 않는다", (status) => {
    expect(
      getDetailRefetchInterval(
        { processingStatus: status, savedAt: justSaved },
        now,
      ),
    ).toBe(false);
  });

  test("PENDING 이어도 저장한 지 오래됐으면 폴링하지 않는다", () => {
    expect(
      getDetailRefetchInterval(
        { processingStatus: "PENDING", savedAt: longAgo },
        now,
      ),
    ).toBe(false);
  });

  test("데이터가 아직 없으면 폴링하지 않는다", () => {
    expect(getDetailRefetchInterval(undefined, now)).toBe(false);
  });
});

// 처리는 보통 몇 초 안에 끝나 처음엔 촘촘히 보고, 서버가 요약을 재시도하는 동안(서버 #168 —
// 60·120·240초 뒤 재시도, PENDING 유지)엔 성기게 본다.
describe("getProcessingPollInterval", () => {
  const now = Date.parse("2026-09-08T00:00:00.000Z");
  const savedBefore = (ms: number) => new Date(now - ms).toISOString();

  test("저장 30초 안에는 3초마다 본다", () => {
    expect(getProcessingPollInterval(savedBefore(0), now)).toBe(3_000);
    expect(getProcessingPollInterval(savedBefore(29_999), now)).toBe(3_000);
  });

  test("30초부터 2분까지는 10초마다 본다", () => {
    expect(getProcessingPollInterval(savedBefore(30_000), now)).toBe(10_000);
    expect(getProcessingPollInterval(savedBefore(119_999), now)).toBe(10_000);
  });

  test("2분부터 서버 재시도가 끝날 때까지는 1분마다 본다", () => {
    expect(getProcessingPollInterval(savedBefore(120_000), now)).toBe(60_000);
    expect(
      getProcessingPollInterval(
        savedBefore(LINK_PROCESSING.maxWaitMs - 1),
        now,
      ),
    ).toBe(60_000);
  });

  // 서버 재시도 일정(약 7~8분)보다 길어야 늦게 끝난 요약을 받는다.
  test("상한은 서버 재시도 일정보다 길다", () => {
    expect(LINK_PROCESSING.maxWaitMs).toBeGreaterThan(8 * 60_000);
  });

  test("상한이 지나면 멈춘다", () => {
    expect(
      getProcessingPollInterval(savedBefore(LINK_PROCESSING.maxWaitMs), now),
    ).toBe(false);
  });

  test("해석할 수 없는 시각은 기다리지 않는다", () => {
    expect(getProcessingPollInterval("언제인지 모름", now)).toBe(false);
  });
});

describe("getSummaryCardRemainingMs", () => {
  const now = Date.parse("2026-09-08T00:00:00.000Z");

  test("저장 2분 뒤까지 남은 시간을 돌려준다", () => {
    expect(
      getSummaryCardRemainingMs(new Date(now - 30_000).toISOString(), now),
    ).toBe(90_000);
  });

  test("2분이 지났거나 해석할 수 없는 시각이면 0 이하다", () => {
    expect(
      getSummaryCardRemainingMs(new Date(now - 120_000).toISOString(), now),
    ).toBeLessThanOrEqual(0);
    expect(getSummaryCardRemainingMs("언제인지 모름", now)).toBeLessThanOrEqual(
      0,
    );
  });
});

describe("toCustomTitle", () => {
  test("앞뒤 공백을 뺀 고친 제목을 돌려준다", () => {
    expect(toCustomTitle("  다시 읽을 글  ", "원본")).toBe("다시 읽을 글");
  });

  // 서버는 빈 customTitle 을 400 으로 거부한다 — 비우면 원본 제목을 쓰라는 뜻이다.
  test("비었거나 공백뿐이면 null", () => {
    expect(toCustomTitle("", "원본")).toBeNull();
    expect(toCustomTitle("   ", "원본")).toBeNull();
    expect(toCustomTitle(null, "원본")).toBeNull();
  });

  test("원본 제목과 같으면 null", () => {
    expect(toCustomTitle(" 원본 ", "원본")).toBeNull();
  });

  // 붙여넣은 줄바꿈이 그대로 제목에 들어가지 않게 한다.
  test("줄바꿈은 공백 하나로 바꾼다", () => {
    expect(toCustomTitle("다시\n읽을\r\n글\n", null)).toBe("다시 읽을 글");
  });

  // 서버는 512자를 넘는 customTitle 을 400 으로 거부한다.
  test("512자를 넘으면 512자로 자른다", () => {
    expect(toCustomTitle("가".repeat(600), null)).toBe("가".repeat(512));
  });

  // 입력칸은 원본 제목을 512자로 잘라 채운다 — 손대지 않고 끝내면 원본을 쓴다.
  test("원본 제목이 길면 512자로 자른 원본과 같을 때 null", () => {
    const original = "가".repeat(600);
    expect(toCustomTitle(original.slice(0, 512), original)).toBeNull();
  });

  test("원본 제목이 없으면 입력한 제목을 그대로 쓴다", () => {
    expect(toCustomTitle("직접 쓴 제목", null)).toBe("직접 쓴 제목");
  });
});
