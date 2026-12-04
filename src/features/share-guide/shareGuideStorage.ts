import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

import { isIOS } from "@/constants/platform.constants";

const PENDING_KEY = "promise9_share_guide_pending";
const SHOWN_KEY = "promise9_share_guide_shown";

// 앱 프로세스만 쓴다. iOS 키체인은 앱을 지워도 남아 AsyncStorage 에, 안드로이드는 백업에서 빠지는 SecureStore 에 둔다.
// 모두 던지지 않는다 — 안내 기록 오류로 저장 흐름이 막히면 안 된다.
async function write(key: string): Promise<void> {
  const at = new Date().toISOString();
  try {
    await (isIOS
      ? AsyncStorage.setItem(key, at)
      : SecureStore.setItemAsync(key, at));
  } catch (error) {
    console.error("[share-guide] 안내 기록 저장 실패", error);
  }
}

async function has(key: string, fallback: boolean): Promise<boolean> {
  try {
    const value = await (isIOS
      ? AsyncStorage.getItem(key)
      : SecureStore.getItemAsync(key));
    return value !== null;
  } catch (error) {
    console.error("[share-guide] 안내 기록 읽기 실패", error);
    return fallback;
  }
}

let hasMarkedPendingThisRuntime = false;

// 같은 실행에서 저장한 직후엔 안내를 띄우지 않는다 — 안내는 다음 실행부터다.
export function hasMarkedShareGuidePendingThisRuntime(): boolean {
  return hasMarkedPendingThisRuntime;
}

export function markShareGuidePending() {
  hasMarkedPendingThisRuntime = true;
  return write(PENDING_KEY);
}

// 읽지 못하면 안 띄우는 쪽이 안전하다.
export const isShareGuidePending = () => has(PENDING_KEY, false);

export const markShareGuideShown = () => write(SHOWN_KEY);

export const hasShownShareGuide = () => has(SHOWN_KEY, true);
