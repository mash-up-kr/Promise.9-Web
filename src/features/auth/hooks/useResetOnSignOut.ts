import { useEffect, useRef } from "react";

import { useSnackbar } from "@/components/ui/snackbar/SnackbarProvider";
import { clearTutorialStage } from "@/features/tutorial/tutorialStorage";
import { resetTutorial } from "@/features/tutorial/tutorialStore";
import { resetTutorialGate } from "@/features/tutorial/useTutorialGate";
import { clearAccountQueries, queryClient } from "@/lib/queryClient";

import type { AuthGateStatus } from "./useAuthGate";

// 세션이 끊기는 길(직접 로그아웃·재발급 거절)이 여럿이라 로그인 상태 전환 한 곳에서 정리한다 — 다음 로그인이 다른 계정일 수 있다.
// 스낵바는 루트 Stack 밖에 그려져 로그인 화면 위에 남고, 보호 화면으로 가는 버튼은 눌러도 들어가지 못한다.
export function useResetOnSignOut(status: AuthGateStatus): void {
  const previousStatus = useRef(status);
  const { hideOnSignOut } = useSnackbar();

  useEffect(() => {
    if (
      previousStatus.current === "authenticated" &&
      status === "unauthenticated"
    ) {
      clearAccountQueries(queryClient);
      hideOnSignOut();
      resetTutorial();
      resetTutorialGate();
      clearTutorialStage();
    }
    previousStatus.current = status;
  }, [status, hideOnSignOut]);
}
