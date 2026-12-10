import { linkQueries } from "@shared/entities/link/link.queries";
import { useSegments } from "expo-router";
import { useEffect, useState } from "react";

import { isShareExtension, isWeb } from "@/constants/platform.constants";
import { appNoticeQueries } from "@/features/app-notice/api/appNotice.queries";
import { claimNoticeSlot } from "@/features/app-notice/noticeSlot";
import { settingsQueries } from "@/features/settings/api/settings.queries";
import { queryClient } from "@/lib/queryClient";
import { finishAppTutorial } from "./tutorial.api";
import { TUTORIAL_LINK_URL } from "./tutorial.constants";
import { readTutorialStage, writeTutorialStage } from "./tutorialStorage";
import { startTutorial } from "./tutorialStore";

export type TutorialGateState = "pending" | "started" | "skipped";

// 실행당 한 번만 판정한다.
let hasEvaluated = false;

export function resetTutorialGateForTest() {
  hasEvaluated = false;
}

function sendFinished() {
  finishAppTutorial().catch((error) => {
    console.error("[tutorial] 완료 기록 전송 실패", error);
  });
}

async function startTutorialIfNeeded(): Promise<TutorialGateState> {
  try {
    const { userId, appTutorialFinishedAt } = await queryClient.fetchQuery({
      ...settingsQueries.profile(),
      staleTime: 0,
    });
    // 필드가 없는 구 서버는 대상이 아니다.
    if (userId === undefined || appTutorialFinishedAt !== null)
      return "skipped";

    const stage = await readTutorialStage(userId);
    if (stage === "done") {
      sendFinished();
      return "skipped";
    }
    // 링크 수는 시작 전에만 본다 — 재개 때는 튜토리얼 링크가 이미 있을 수 있다.
    if (stage === null) {
      const { links } = await queryClient.fetchQuery(
        linkQueries.list({ limit: 1 }),
      );
      if (links.length > 0) {
        sendFinished();
        return "skipped";
      }
    }
    if (!claimNoticeSlot("tutorial")) return "skipped";

    if (stage === null) await writeTutorialStage(userId, "started");
    const remoteUrl = queryClient.getQueryData(
      appNoticeQueries.release().queryKey,
    )?.tutorial?.linkUrl;
    startTutorial({
      userId,
      linkUrl: remoteUrl ?? TUTORIAL_LINK_URL,
      step: stage === "saved" ? 5 : 1,
    });
    return "started";
  } catch (error) {
    console.error("[tutorial] 대상 판정 실패", error);
    return "skipped";
  }
}

/** 홈에 처음 왔을 때 판정한다. 판정이 끝나기 전(pending)엔 뒤 순서 안내가 기다린다. */
export function useTutorialGate({
  isEnabled,
}: {
  isEnabled: boolean;
}): TutorialGateState {
  const isUnsupported = isWeb || isShareExtension();
  const [state, setState] = useState<TutorialGateState>(
    isUnsupported ? "skipped" : "pending",
  );
  const segments: string[] = useSegments();
  const isHome =
    segments[0] === "(tabs)" &&
    (segments.length === 1 || segments[1] === "index");

  useEffect(
    function evaluateOnceAtHome() {
      if (!isEnabled || !isHome || isUnsupported || hasEvaluated) return;
      hasEvaluated = true;
      startTutorialIfNeeded().then(setState);
    },
    [isEnabled, isHome, isUnsupported],
  );

  return state;
}
