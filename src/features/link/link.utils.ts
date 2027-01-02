import type {
  LinkDetail,
  LinkProcessingStatus,
} from "@shared/types/link.types";
import { isNil } from "es-toolkit";
import { LINK_PROCESSING } from "./link.constants";
import { CUSTOM_TITLE_MAX_LENGTH } from "./link.contracts";

/**
 * AI 요약 영역 노출 여부 — 처리 중이거나 요약 텍스트가 있을 때만 보인다.
 * 실패·미지원(요약 없음)이면 영역 자체를 숨긴다(정책). 스크린이 래퍼 조건부 렌더에 재사용한다.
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

/**
 * 저장한 지 얼마 안 돼 아직 서버 처리를 기다릴 만한 링크인지.
 * 해석할 수 없는 시각은 기다리지 않는 쪽으로 본다 — 끝나지 않는 폴링보다 늦은 갱신이 낫다.
 */
export function isWithinProcessingWindow(
  savedAt: string,
  now: number = Date.now(),
): boolean {
  const saved = Date.parse(savedAt);
  return Number.isFinite(saved) && now - saved < LINK_PROCESSING.maxWaitMs;
}

/**
 * 링크 상세를 다시 조회할 간격 — 상세 쿼리의 `refetchInterval` 함수로 쓴다.
 *
 * 상세 응답은 처리 상태를 직접 주므로 PENDING 인 동안만 조회하고 확정되면 멈춘다.
 * 상태가 끝내 확정되지 않는 경우를 대비해 저장 시각 상한도 함께 본다.
 */
export function getDetailRefetchInterval(
  detail: Pick<LinkDetail, "processingStatus" | "savedAt"> | undefined,
  now: number = Date.now(),
): number | false {
  if (detail?.processingStatus !== "PENDING") {
    return false;
  }
  return isWithinProcessingWindow(detail.savedAt, now)
    ? LINK_PROCESSING.pollIntervalMs
    : false;
}
