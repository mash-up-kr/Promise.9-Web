import axios, { type AxiosInstance } from "axios";

import type { SuccessResponse } from "./api.types";
import { refreshResponseSchema } from "./auth.contracts";
import { clearTokens, getRefreshToken, runExclusive, setTokens } from "./token";

// 인터셉터 없는 별도 인스턴스 — 재발급 요청 자체가 401 refresh 루프를 트리거하지 않도록 한다.
// 최초 호출 시 지연 생성한다(모듈 로드 시점 부작용 제거).
let authClient: AxiosInstance | null = null;
function getAuthClient(): AxiosInstance {
  authClient ??= axios.create({
    baseURL: process.env.EXPO_PUBLIC_API_BASE_URL,
    timeout: 10_000,
  });
  return authClient;
}

let inFlight: Promise<string> | null = null;

let onSessionRejected: ((refreshToken: string) => void) | null = null;

// 서버가 세션을 거절해 로그아웃될 때 부를 처리기 — 앱은 거절된 토큰으로 로그아웃을 보내 이 기기의 푸시 토큰을 지운다.
export function setSessionRejectedHandler(
  handler: ((refreshToken: string) => void) | null,
): void {
  onSessionRejected = handler;
}

// 401 재발급. 같은 문서 안의 동시 호출은 진행 중인 하나를 공유하고, 다른 문서와는
// `runExclusive` 로 직렬화한다(둘 다 없으면 RTR 이 뒤늦은 재발급을 재사용으로 거부한다).
export function refreshAccessToken(): Promise<string> {
  inFlight ??= runExclusive(doRefresh).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

/**
 * 진행 중인 재발급이 끝날 때(성공·실패 무관) 풀리는 Promise — 없으면 null.
 * 곧 종료되는 실행 컨텍스트(iOS 공유 익스텐션)가 재발급을 끊지 않도록 기다리는 데 쓴다.
 * 결과는 재발급을 부른 쪽이 이미 처리하므로 여기선 끝나기만 기다린다.
 */
export function getPendingRefresh(): Promise<void> | null {
  return (
    inFlight?.then(
      () => undefined,
      () => undefined,
    ) ?? null
  );
}

// 리프레시 토큰은 반드시 배타 구간 **안에서** 읽는다 — 기다리는 동안 다른 문서가 회전시켰다면
// 그 새 토큰을 읽어야 한다.
async function doRefresh(): Promise<string> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) {
    await clearTokens();
    throw new Error("리프레시 토큰이 없어 재발급할 수 없습니다.");
  }
  try {
    const { data } = await getAuthClient().post<SuccessResponse<unknown>>(
      "/auth/refresh",
      { refreshToken },
    );
    const parsed = refreshResponseSchema.parse(data.data);
    await setTokens(parsed.accessToken, parsed.refreshToken);
    return parsed.accessToken;
  } catch (error) {
    // 서버가 토큰을 거절했을 때만 지운다 — 네트워크·타임아웃·5xx 같은 일시 장애로 세션을 날리지 않도록
    // (공유 익스텐션은 매 실행마다 refresh 를 거치므로 그 영향이 메인 앱까지 미친다).
    if (isTokenRejected(error)) {
      onSessionRejected?.(refreshToken);
      // 응답을 기다리는 사이 새 로그인이 토큰을 바꿨다면 그 세션은 남긴다.
      if ((await getRefreshToken()) === refreshToken) await clearTokens();
    }
    throw error;
  }
}

function isTokenRejected(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false;
  const status = error.response?.status;
  return status === 401 || status === 403;
}
