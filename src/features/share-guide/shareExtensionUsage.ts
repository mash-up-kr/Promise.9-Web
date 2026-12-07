import * as SecureStore from "expo-secure-store";

import { APP_GROUP_KEYCHAIN_OPTIONS } from "@/lib/tokenStorage";

const USED_KEY = "promise9_share_extension_used";

// 공유 확장(별도 프로세스)이 쓰는 값이라 App Group 키체인에 둔다 — 확장은 이 파일만 import 한다(AsyncStorage 는 확장 타깃에서 빠져 있다).
// 모두 던지지 않는다 — 안내 기록 오류로 저장 흐름이 막히면 안 된다.
export async function markShareExtensionUsed(): Promise<void> {
  try {
    await SecureStore.setItemAsync(
      USED_KEY,
      new Date().toISOString(),
      APP_GROUP_KEYCHAIN_OPTIONS,
    );
  } catch (error) {
    console.error("[share-guide] 공유 확장 사용 기록 저장 실패", error);
  }
}

export async function hasUsedShareExtension(): Promise<boolean> {
  try {
    return (
      (await SecureStore.getItemAsync(USED_KEY, APP_GROUP_KEYCHAIN_OPTIONS)) !==
      null
    );
  } catch (error) {
    // 읽지 못하면 안 띄우는 쪽이 안전하다.
    console.error("[share-guide] 공유 확장 사용 기록 읽기 실패", error);
    return true;
  }
}
