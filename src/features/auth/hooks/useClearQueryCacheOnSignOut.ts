import { useEffect, useRef } from "react";

import { queryClient } from "@/lib/queryClient";

import type { AuthGateStatus } from "./useAuthGate";

// 세션이 끊기는 길(직접 로그아웃·재발급 거절)이 여럿이라 로그인 상태 전환 한 곳에서 비운다 — 다음 로그인이 다른 계정일 수 있다.
export function useClearQueryCacheOnSignOut(status: AuthGateStatus): void {
  const previousStatus = useRef(status);

  useEffect(() => {
    if (
      previousStatus.current === "authenticated" &&
      status === "unauthenticated"
    ) {
      queryClient.clear();
    }
    previousStatus.current = status;
  }, [status]);
}
