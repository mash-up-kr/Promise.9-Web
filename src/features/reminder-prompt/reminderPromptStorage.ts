import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

import { isIOS } from "@/constants/platform.constants";

import { clearReminderPromptPending } from "./reminderPromptPending";

export {
  isReminderPromptPending,
  markReminderPromptPending,
} from "./reminderPromptPending";

const SHOWN_KEY = "promise9_reminder_prompt_shown";

// 표시 기록은 앱 프로세스만 쓴다. iOS 키체인은 앱을 지워도 남아 AsyncStorage 에, 안드로이드는 백업에서 빠지는 SecureStore 에 둔다.
export async function markReminderPromptShown(): Promise<void> {
  const shownAt = new Date().toISOString();
  try {
    await (isIOS
      ? AsyncStorage.setItem(SHOWN_KEY, shownAt)
      : SecureStore.setItemAsync(SHOWN_KEY, shownAt));
  } catch (error) {
    console.error("[reminder-prompt] 안내 기록 저장 실패", error);
  }
  await clearReminderPromptPending();
}

export async function hasShownReminderPrompt(): Promise<boolean> {
  try {
    const shownAt = await (isIOS
      ? AsyncStorage.getItem(SHOWN_KEY)
      : SecureStore.getItemAsync(SHOWN_KEY));
    return shownAt !== null;
  } catch (error) {
    // 읽지 못하면 안 띄우는 쪽이 안전하다.
    console.error("[reminder-prompt] 안내 기록 읽기 실패", error);
    return true;
  }
}
