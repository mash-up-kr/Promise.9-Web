import AsyncStorage from "@react-native-async-storage/async-storage";

// 제목 수정 도움말(링크 상세)은 기기마다 한 번만 띄운다. 띄웠거나 제목을 고친 적 있으면(저장 시트 · 상세) 같은 기록을 남긴다.
// 웹도 AsyncStorage(localStorage)로 같은 동작을 한다. 모두 던지지 않는다 — 안내 기록 오류로 화면이 막히면 안 된다.
const DONE_KEY = "promise9_title_edit_help_done";

export async function hasDoneTitleEditHelp(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(DONE_KEY)) !== null;
  } catch (error) {
    // 읽지 못하면 안 띄우는 쪽이 안전하다.
    console.error("[title-edit-help] 안내 기록 읽기 실패", error);
    return true;
  }
}

export async function markTitleEditHelpDone(): Promise<void> {
  try {
    await AsyncStorage.setItem(DONE_KEY, new Date().toISOString());
  } catch (error) {
    console.error("[title-edit-help] 안내 기록 저장 실패", error);
  }
}

let isDeferred = false;

/** 튜토리얼 5단계 카드로 연 상세에는 띄우지 않고 다음 진입에 띄운다 — 카드를 연 순간 표시한다. */
export function deferTitleEditHelp() {
  isDeferred = true;
}

/** 상세가 열릴 때 한 번 확인한다. 상세는 데이터를 받은 뒤 그려져, 카드를 연 표시가 늘 먼저 남는다. */
export function consumeTitleEditHelpDeferral(): boolean {
  const wasDeferred = isDeferred;
  isDeferred = false;
  return wasDeferred;
}
