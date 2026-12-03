import * as SecureStore from "expo-secure-store";

import { APP_GROUP_KEYCHAIN_OPTIONS } from "@/lib/tokenStorage";

const PENDING_KEY = "promise9_reminder_prompt_pending";
const SHOWN_KEY = "promise9_reminder_prompt_shown";

// 공유 익스텐션(별도 프로세스)과 같은 값을 봐야 해서 AsyncStorage 가 아닌 App Group 키체인을 쓴다.
// 읽기·쓰기 모두 던지지 않는다 — 안내 기록 오류로 저장 흐름이 막히면 안 된다.
async function readItem(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key, APP_GROUP_KEYCHAIN_OPTIONS);
  } catch (error) {
    console.error("[reminder-prompt] 안내 기록 읽기 실패", error);
    throw error;
  }
}

async function writeItem(key: string, value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, value, APP_GROUP_KEYCHAIN_OPTIONS);
  } catch (error) {
    console.error("[reminder-prompt] 안내 기록 저장 실패", error);
  }
}

async function deleteItem(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(key, APP_GROUP_KEYCHAIN_OPTIONS);
  } catch (error) {
    console.error("[reminder-prompt] 안내 기록 삭제 실패", error);
  }
}

export function markReminderPromptPending(): Promise<void> {
  return writeItem(PENDING_KEY, "1");
}

export async function isReminderPromptPending(): Promise<boolean> {
  try {
    return (await readItem(PENDING_KEY)) !== null;
  } catch {
    return false;
  }
}

export async function markReminderPromptShown(): Promise<void> {
  await writeItem(SHOWN_KEY, new Date().toISOString());
  await deleteItem(PENDING_KEY);
}

export async function hasShownReminderPrompt(): Promise<boolean> {
  try {
    return (await readItem(SHOWN_KEY)) !== null;
  } catch {
    // 읽지 못하면 안 띄우는 쪽이 안전하다.
    return true;
  }
}
