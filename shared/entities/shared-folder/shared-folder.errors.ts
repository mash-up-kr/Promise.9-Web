// "@shared/api" 배럴 대신 errors 모듈을 직접 참조한다 — 배럴은 client.ts(env 필수)를 함께
// 끌어오는데, 이 파일은 화면에서도 쓰여 env 를 안 채운 테스트에서도 깨지면 안 된다.
import { isApiError } from "@shared/api/errors";

/** 서버 폴더 도메인 errorCode 중 공유 폴더 읽기가 쓰는 값 — 서버 `docs/policy/error-code.md` 기준. */
export const SHARED_FOLDER_ERROR_CODE = {
  /** 없는 토큰·공유를 끈 폴더·삭제된 폴더(404). */
  UNAVAILABLE: 920004,
} as const;

export function isSharedFolderUnavailableError(error: unknown): boolean {
  return (
    isApiError(error) &&
    error.payload?.error?.errorCode === SHARED_FOLDER_ERROR_CODE.UNAVAILABLE
  );
}
