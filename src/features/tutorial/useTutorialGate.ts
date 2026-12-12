import { linkQueries } from "@shared/entities/link/link.queries";
import { withTimeout } from "es-toolkit";
import { useSegments } from "expo-router";
import { useEffect, useRef, useState } from "react";

import { isShareExtension, isWeb } from "@/constants/platform.constants";
import { appNoticeQueries } from "@/features/app-notice/api/appNotice.queries";
import {
  claimNoticeSlot,
  returnNoticeSlot,
} from "@/features/app-notice/noticeSlot";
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
// 로그아웃마다 올린다. 로그아웃 전에 시작한 판정·시작의 늦은 결과를 버리는 데 쓴다.
let generation = 0;

// 뒤 순서 안내가 판정을 기다리므로, 넘으면 이번 실행은 건너뛴다. 다음 실행에 다시 판정한다.
const EVALUATE_TIMEOUT_MS = 5000;

export function resetTutorialGate() {
  hasEvaluated = false;
  generation += 1;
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
    return await withTimeout(evaluateEligibility, EVALUATE_TIMEOUT_MS);
  } catch (error) {
    console.error("[tutorial] 대상 판정 실패", error);
    return null;
  }
}

async function evaluateEligibility(): Promise<Eligibility | null> {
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
}

/** 홈에서만 시작한다. 판정 뒤 홈에 오기 전에 직접 저장했을 수 있어 처음 시작이면 링크 수를 다시 본다. */
async function startEligibleTutorial(
  { userId, stage }: Eligibility,
  isHomeNow: () => boolean,
  isSameAccount: () => boolean,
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
  // 기록을 쓰는 사이 로그아웃했으면 시작하지 않는다. 자리는 다음 계정 몫으로 남는다.
  if (!isSameAccount()) return "skipped";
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
    function returnReservedSlotWhenSkipped() {
      if (state === "skipped") returnNoticeSlot("tutorial");
    },
    [state],
  );

  useEffect(
    function evaluateOncePerAccount() {
      if (!isEnabled || isUnsupported || hasEvaluated) return;
      hasEvaluated = true;
      const startedGeneration = generation;
      evaluateTutorial().then((result) => {
        if (startedGeneration !== generation) return;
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
      const startedGeneration = generation;
      const isSameAccount = () => startedGeneration === generation;
      startEligibleTutorial(
        eligibility,
        () => isHomeRef.current,
        isSameAccount,
      ).then((next) => {
        if (!isSameAccount()) return;
        if (next === "pending") isStartingRef.current = false;
        else setEligibility(null);
        setState(next);
      });
    },
    [eligibility, isHome],
  );

  return state;
}
