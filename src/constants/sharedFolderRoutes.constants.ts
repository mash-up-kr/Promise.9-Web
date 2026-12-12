import type { Href } from "expo-router";

// 공유 폴더 저장 흐름의 경로. routes.constants 는 공유 익스텐션 번들에 들어가 OTA 로 바뀌지 않으므로 따로 둔다.

/** 로그인 화면 `next` 화이트리스트 키 — 로그인 뒤 그 공유 폴더로 돌아와 한 번 저장한다. */
export const SHARE_LOGIN_NEXT_SHARED_FOLDER = "shared-folder";

/** app.json 의 scheme — 웹에서 설치된 앱을 열 때 쓴다. */
export const APP_SCHEME_URL = "promise9web://";

// 서버 토큰은 base64url 이다. 로그인 화면이 URL 로 받은 값을 경로에 넣기 전에 거른다.
export function isShareToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value);
}

export function sharedFolderLoginHref(shareToken: string) {
  return {
    pathname: "/login",
    params: { next: SHARE_LOGIN_NEXT_SHARED_FOLDER, token: shareToken },
  } as const satisfies Href;
}

export function sharedFolderAppUrl(shareToken: string) {
  return `${APP_SCHEME_URL}shared/${encodeURIComponent(shareToken)}`;
}

/** 모바일 웹 저장 완료 시트 — 로그인하고 바로 저장했으면 afterLogin 문구를 쓴다. */
export type SharedFolderSavedVariant = "member" | "afterLogin";

export function sharedFolderSavedHref(
  folderId: number,
  variant: SharedFolderSavedVariant,
) {
  return {
    pathname: "/shared-folder-saved",
    params: { folderId: String(folderId), variant },
  } as const satisfies Href;
}
