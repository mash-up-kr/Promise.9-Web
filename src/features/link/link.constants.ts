/**
 * 저장 직후 서버가 제목·썸네일·요약을 채우는 동안의 재조회 정책 — 홈 목록과 링크 상세가 함께 쓴다.
 *
 * 둘 다 `processingStatus` 가 PENDING 인 동안만 조회한다. 처리는 보통 몇 초 안에 끝나 처음엔 촘촘히 보고,
 * 서버가 요약을 재시도하는 동안엔 성기게 본다(서버 #168 — 60·120·240초 뒤 재시도, 그동안 PENDING 유지).
 * 상태가 끝내 확정되지 않는 경우를 대비해 저장 시각 상한을 두어, 그런 링크 하나로 폴링이 영원히 멈추지 않는 일을 막는다.
 */
export const LINK_PROCESSING = {
  /** 저장 후 이 시간 동안은 fastPollIntervalMs 로 본다(ms) */
  fastPollWindowMs: 30_000,
  fastPollIntervalMs: 3_000,
  pollIntervalMs: 10_000,
  /** 저장 후 이 시간이 지나도 요약 중이면 요약 카드를 숨기고 slowPollIntervalMs 로 본다(ms) */
  summaryCardMaxWaitMs: 2 * 60_000,
  slowPollIntervalMs: 60_000,
  /** 저장 시각으로부터 이 시간이 지나면 더 이상 처리 중으로 보지 않는다(ms). 서버 재시도 일정(약 7~8분)보다 길게 둔다. */
  maxWaitMs: 10 * 60_000,
} as const;
