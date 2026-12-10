import {
  isShareToken,
  sharedFolderAppUrl,
  sharedFolderLoginHref,
  sharedFolderSavedHref,
} from "./sharedFolderRoutes.constants";

describe("sharedFolderRoutes.constants", () => {
  test("isShareToken 은 base64url 문자만 받아 경로·스킴이 섞인 값을 거른다", () => {
    expect(isShareToken("Zm9sZGVyLXNoYXJlLXRva2VuLWV4YW1wbGU")).toBe(true);
    expect(isShareToken("ab_-9")).toBe(true);
    expect(isShareToken("")).toBe(false);
    expect(isShareToken("../settings")).toBe(false);
    expect(isShareToken("https://evil.example")).toBe(false);
    expect(isShareToken("a".repeat(65))).toBe(false);
    expect(isShareToken(["abc"])).toBe(false);
    expect(isShareToken(undefined)).toBe(false);
  });

  test("sharedFolderLoginHref 는 화이트리스트 키와 토큰을 담은 로그인 Href 를 만든다", () => {
    expect(sharedFolderLoginHref("abc")).toEqual({
      pathname: "/login",
      params: { next: "shared-folder", token: "abc" },
    });
  });

  test("sharedFolderAppUrl 은 앱 스킴으로 공유 폴더를 여는 주소를 만든다", () => {
    expect(sharedFolderAppUrl("abc")).toBe("promise9web://shared/abc");
  });

  test("sharedFolderSavedHref 는 저장 완료 시트에 복사된 폴더와 문구 종류를 넘긴다", () => {
    expect(sharedFolderSavedHref(123, "afterLogin")).toEqual({
      pathname: "/shared-folder-saved",
      params: { folderId: "123", variant: "afterLogin" },
    });
  });
});
