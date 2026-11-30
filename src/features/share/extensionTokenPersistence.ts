import type { TokenPersistence } from "@shared/api";

/**
 * 익스텐션은 푸시 토큰을 몰라 세션 거절 때 로그아웃을 보낼 수 없다 — 거절된 리프레시 토큰을 키체인에 남겨
 * 메인 앱이 다음 실행에 같은 거절을 받고 푸시 토큰과 함께 로그아웃을 보내게 한다. 익스텐션 실행 안에서만 로그아웃으로 본다.
 */
export function keepRejectedRefreshToken(
  base: TokenPersistence,
): TokenPersistence {
  let isSignedOut = false;
  return {
    ...base,
    async getRefreshToken() {
      return isSignedOut ? null : base.getRefreshToken();
    },
    async setRefreshToken(token) {
      if (!token) {
        isSignedOut = true;
        return;
      }
      await base.setRefreshToken(token);
      isSignedOut = false;
    },
  };
}
