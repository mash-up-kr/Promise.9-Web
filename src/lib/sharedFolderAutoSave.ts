// 로그인 화면이 표시하고 공유 폴더 화면이 소비한다(정책 5-④).
// 메모리에만 두어 새로고침·주소 재진입으로는 다시 저장되지 않고, 주소만으로 저장을 일으킬 수도 없다.
let pendingToken: string | null = null;

export function markSharedFolderAutoSave(shareToken: string) {
  pendingToken = shareToken;
}

export function consumeSharedFolderAutoSave(shareToken: string): boolean {
  if (pendingToken !== shareToken) return false;
  pendingToken = null;
  return true;
}
