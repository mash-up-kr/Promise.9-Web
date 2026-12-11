// 공유 폴더 화면이 [폴더 저장하기]로 요청하고, 로그인 화면이 표시하고, 공유 폴더 화면이 소비한다(정책 5-④).
// 메모리에만 두어 새로고침·주소 재진입으로는 다시 저장되지 않는다. 요청 없이 로그인 주소로만 들어오면 저장하지 않는다.
let requestedToken: string | null = null;
let pendingToken: string | null = null;

export function requestSharedFolderAutoSave(shareToken: string) {
  requestedToken = shareToken;
}

export function markSharedFolderAutoSave(shareToken: string) {
  if (requestedToken === shareToken) pendingToken = shareToken;
  requestedToken = null;
}

// 어느 공유 폴더에서 소비하든 표시는 지운다 — 남겨 두면 나중에 그 폴더를 열 때 묻지 않고 저장된다.
export function consumeSharedFolderAutoSave(shareToken: string): boolean {
  const isMatched = pendingToken === shareToken;
  pendingToken = null;
  return isMatched;
}

export function resetSharedFolderAutoSaveForTest() {
  requestedToken = null;
  pendingToken = null;
}
