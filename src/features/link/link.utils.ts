import type {
  LinkDetail,
  LinkProcessingStatus,
} from "@shared/types/link.types";
import { isNil } from "es-toolkit";
import { LINK_PROCESSING } from "./link.constants";
import { CUSTOM_TITLE_MAX_LENGTH } from "./link.contracts";

/**
 * AI 요약 영역 노출 여부 — 처리 중이거나 요약 텍스트가 있을 때만 보인다.
 * 실패·미지원(요약 없음)이면 영역 자체를 숨긴다(정책). 요약 중 카드의 2분 상한은 AiSummarySection 이 따로 본다.
 */
export function shouldShowAiSummary(
  status: LinkProcessingStatus,
  summary: string | null,
): boolean {
  return status === "PENDING" || (!isNil(summary) && summary.trim() !== "");
}

/**
 * 입력한 제목을 서버 `customTitle` 로 바꾼다 — 비었거나 원본 제목과 같으면 null(원본 제목을 쓴다).
 * 서버는 빈 값과 512자 초과를 400 으로 거부한다. 붙여넣은 줄바꿈은 공백 하나로 바꾼다.
 */
export function toCustomTitle(
  input: string | null,
  originalTitle: string | null,
): string | null {
  const title = normalizeCustomTitle(input);
  if (!title || title === normalizeCustomTitle(originalTitle)) return null;
  return title;
}

/** customTitle 로 보낼 모양으로 다듬는다 — 입력칸을 원본 제목으로 채울 때도 써야 손대지 않으면 null 이 된다. */
export function normalizeCustomTitle(title: string | null): string {
  return (title ?? "")
    .replace(/\r\n?|\n/g, " ")
    .trim()
    .slice(0, CUSTOM_TITLE_MAX_LENGTH)
    .trimEnd();
}

// Hermes 의 URL 구현이 불완전해 정규식으로 파싱한다.
export function getDomain(url: string): string | null {
  const matched = url.match(/^https?:\/\/([^/?#:]+)/i);
  if (!matched) return null;
  return matched[1].toLowerCase().replace(/^www\./, "");
}

// 해석할 수 없는 시각은 오래된 것으로 본다 — 끝나지 않는 폴링보다 늦은 갱신이 낫다.
function getElapsedSinceSaved(savedAt: string, now: number): number {
  const saved = Date.parse(savedAt);
  return Number.isFinite(saved) ? now - saved : Number.POSITIVE_INFINITY;
}

/** 처리 중(PENDING)인 링크를 다시 조회할 간격 — 저장한 지 오래될수록 성기게 보고, 상한이 지나면 멈춘다(false). */
export function getProcessingPollInterval(
  savedAt: string,
  now: number = Date.now(),
): number | false {
  const elapsed = getElapsedSinceSaved(savedAt, now);
  if (elapsed < LINK_PROCESSING.fastPollWindowMs) {
    return LINK_PROCESSING.fastPollIntervalMs;
  }
  if (elapsed < LINK_PROCESSING.summaryCardMaxWaitMs) {
    return LINK_PROCESSING.pollIntervalMs;
  }
  if (elapsed < LINK_PROCESSING.maxWaitMs) {
    return LINK_PROCESSING.slowPollIntervalMs;
  }
  return false;
}

/** 요약 중 카드를 숨길 때까지 남은 시간(ms). 0 이하면 이미 숨길 때다. */
export function getSummaryCardRemainingMs(
  savedAt: string,
  now: number = Date.now(),
): number {
  return (
    LINK_PROCESSING.summaryCardMaxWaitMs - getElapsedSinceSaved(savedAt, now)
  );
}

/**
 * 링크 상세를 다시 조회할 간격 — 상세 쿼리의 `refetchInterval` 함수로 쓴다.
 *
 * 상세 응답은 처리 상태를 직접 주므로 PENDING 인 동안만 조회하고 확정되면 멈춘다.
 */
export function getDetailRefetchInterval(
  detail: Pick<LinkDetail, "processingStatus" | "savedAt"> | undefined,
  now: number = Date.now(),
): number | false {
  if (detail?.processingStatus !== "PENDING") {
    return false;
  }
  return getProcessingPollInterval(detail.savedAt, now);
}
