import * as SecureStore from "expo-secure-store";

import { APP_GROUP_KEYCHAIN_OPTIONS } from "@/lib/tokenStorage";

const PENDING_KEY = "promise9_reminder_prompt_pending";

// 공유 확장(별도 프로세스)도 쓰는 값이라 App Group 키체인에 둔다 — 확장은 이 파일만 import 한다(AsyncStorage 는 확장 타깃에서 빠져 있다).
// 모두 던지지 않는다 — 안내 기록 오류로 저장 흐름이 막히면 안 된다.
export async function markReminderPromptPending(): Promise<void> {
  try {
    await SecureStore.setItemAsync(
      PENDING_KEY,
      "1",
      APP_GROUP_KEYCHAIN_OPTIONS,
    );
  } catch (error) {
    console.error("[reminder-prompt] 안내 대기 저장 실패", error);
  }
}

export async function isReminderPromptPending(): Promise<boolean> {
  try {
    return (
      (await SecureStore.getItemAsync(
        PENDING_KEY,
        APP_GROUP_KEYCHAIN_OPTIONS,
      )) !== null
    );
  } catch (error) {
    console.error("[reminder-prompt] 안내 대기 읽기 실패", error);
    return false;
  }
}

export async function clearReminderPromptPending(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(PENDING_KEY, APP_GROUP_KEYCHAIN_OPTIONS);
  } catch (error) {
    console.error("[reminder-prompt] 안내 대기 삭제 실패", error);
  }
}
