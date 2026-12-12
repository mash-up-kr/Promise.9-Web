import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

import { isIOS } from "@/constants/platform.constants";

export type TutorialStage = "started" | "saved" | "done";

const KEY = "promise9_app_tutorial";
const STAGES: readonly TutorialStage[] = ["started", "saved", "done"];

// iOS 키체인은 앱을 지워도 남아 AsyncStorage 에, 안드로이드는 백업에서 빠지는 SecureStore 에 둔다(shareGuideStorage 와 같음).
const storage = {
  get: (key: string) =>
    isIOS ? AsyncStorage.getItem(key) : SecureStore.getItemAsync(key),
  set: (key: string, value: string) =>
    isIOS
      ? AsyncStorage.setItem(key, value)
      : SecureStore.setItemAsync(key, value),
  remove: (key: string) =>
    isIOS ? AsyncStorage.removeItem(key) : SecureStore.deleteItemAsync(key),
};

/** 이 계정의 진행 기록. 다른 계정 기록·깨진 값은 없는 것으로 본다. 읽기 실패는 던진다 — 판정하는 쪽이 이번엔 건너뛴다. */
export async function readTutorialStage(
  userId: number,
): Promise<TutorialStage | null> {
  const raw = await storage.get(KEY);
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "userId" in parsed &&
      "stage" in parsed &&
      parsed.userId === userId &&
      STAGES.includes(parsed.stage as TutorialStage)
    ) {
      return parsed.stage as TutorialStage;
    }
  } catch {
    // 깨진 값은 기록이 없던 것과 같다.
  }
  return null;
}

export async function writeTutorialStage(
  userId: number,
  stage: TutorialStage,
): Promise<void> {
  try {
    await storage.set(KEY, JSON.stringify({ userId, stage }));
  } catch (error) {
    console.error("[tutorial] 진행 기록 저장 실패", error);
  }
}

export async function clearTutorialStage(): Promise<void> {
  try {
    await storage.remove(KEY);
  } catch (error) {
    console.error("[tutorial] 진행 기록 삭제 실패", error);
  }
}
