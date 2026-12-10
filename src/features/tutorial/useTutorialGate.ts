import { linkQueries } from "@shared/entities/link/link.queries";
import { useSegments } from "expo-router";
import { useEffect, useRef, useState } from "react";

import { isShareExtension, isWeb } from "@/constants/platform.constants";
import { appNoticeQueries } from "@/features/app-notice/api/appNotice.queries";
import { claimNoticeSlot } from "@/features/app-notice/noticeSlot";
import { settingsQueries } from "@/features/settings/api/settings.queries";
import { queryClient } from "@/lib/queryClient";
import { finishAppTutorial } from "./tutorial.api";
import { TUTORIAL_LINK_URL } from "./tutorial.constants";
import {
  readTutorialStage,
  type TutorialStage,
  writeTutorialStage,
} from "./tutorialStorage";
import { startTutorial } from "./tutorialStore";

export type TutorialGateState = "pending" | "started" | "skipped";

interface Eligibility {
  userId: number;
  stage: Exclude<TutorialStage, "done"> | null;
}

// 계정당(로그인 한 번) 한 번만 판정한다 — 로그아웃하면 되돌린다.
let hasEvaluated = false;

export function resetTutorialGate() {
  hasEvaluated = false;
}

function sendFinished() {
  finishAppTutorial().catch((error) => {
    console.error("[tutorial] 완료 기록 전송 실패", error);
  });
}

async function hasAnyLink(): Promise<boolean> {
  const { links } = await queryClient.fetchQuery({
    ...linkQueries.list({ limit: 1 }),
    staleTime: 0,
  });
  return links.length > 0;
}

/** 대상이면 계정·기기 기록을, 아니면 null. 화면과 무관하게 판정한다. */
async function evaluateTutorial(): Promise<Eligibility | null> {
  try {
    const { userId, appTutorialFinishedAt } = await queryClient.fetchQuery({
      ...settingsQueries.profile(),
      staleTime: 0,
    });
    // 필드가 없는 구 서버는 대상이 아니다.
    if (userId === undefined || appTutorialFinishedAt !== null) return null;

    const stage = await readTutorialStage(userId);
    if (stage === "done") {
      sendFinished();
      return null;
    }
    // 링크 수는 시작 전에만 본다 — 재개 때는 튜토리얼 링크가 이미 있을 수 있다.
    if (stage === null && (await hasAnyLink())) {
      sendFinished();
      return null;
    }
    return { userId, stage };
  } catch (error) {
    console.error("[tutorial] 대상 판정 실패", error);
    return null;
  }
}

/** 홈에서만 시작한다. 판정 뒤 홈에 오기 전에 직접 저장했을 수 있어 처음 시작이면 링크 수를 다시 본다. */
async function startEligibleTutorial(
  { userId, stage }: Eligibility,
  isHomeNow: () => boolean,
): Promise<TutorialGateState> {
  try {
    if (stage === null && (await hasAnyLink())) {
      sendFinished();
      return "skipped";
    }
  } catch (error) {
    console.error("[tutorial] 대상 판정 실패", error);
    return "skipped";
  }
  if (!isHomeNow()) return "pending";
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
}

/**
 * 대상 판정은 어느 화면에서든 바로 하고, 대상이 아니면 곧바로 skipped 로 뒤 순서 안내를 풀어 준다.
 * 대상이면 홈에 올 때까지 pending 으로 기다렸다가 시작한다.
 */
export function useTutorialGate({
  isEnabled,
  isSignedIn,
}: {
  isEnabled: boolean;
  isSignedIn: boolean;
}): TutorialGateState {
  const isUnsupported = isWeb || isShareExtension();
  const initialState: TutorialGateState = isUnsupported ? "skipped" : "pending";
  const [state, setState] = useState<TutorialGateState>(initialState);
  const [eligibility, setEligibility] = useState<Eligibility | null>(null);
  const isStartingRef = useRef(false);
  const segments: string[] = useSegments();
  const isHome =
    segments[0] === "(tabs)" &&
    (segments.length === 1 || segments[1] === "index");
  const isHomeRef = useRef(isHome);
  isHomeRef.current = isHome;

  // biome-ignore lint/correctness/useExhaustiveDependencies: isSignedIn 은 계정이 바뀔 때 되돌리려는 트리거다
  useEffect(
    function resetOnAccountChange() {
      setState(initialState);
      setEligibility(null);
      isStartingRef.current = false;
    },
    [isSignedIn, initialState],
  );

  useEffect(
    function evaluateOncePerAccount() {
      if (!isEnabled || isUnsupported || hasEvaluated) return;
      hasEvaluated = true;
      evaluateTutorial().then((result) => {
        if (result === null) setState("skipped");
        else setEligibility(result);
      });
    },
    [isEnabled, isUnsupported],
  );

  useEffect(
    function startAtHome() {
      if (!eligibility || !isHome || isStartingRef.current) return;
      isStartingRef.current = true;
      startEligibleTutorial(eligibility, () => isHomeRef.current).then(
        (next) => {
          if (next === "pending") isStartingRef.current = false;
          else setEligibility(null);
          setState(next);
        },
      );
    },
    [eligibility, isHome],
  );

  return state;
}
