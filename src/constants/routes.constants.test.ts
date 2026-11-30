import {
  archiveDetailHref,
  createLinkHandoffPath,
  decodeSharedUrl,
  encodeSharedUrl,
  linkDetailHref,
  moveLinksHref,
  ROUTES,
  sharedFolderHref,
  sharedFolderUrl,
  shareLoginHandoffPath,
} from "./routes.constants";

describe("routes.constants", () => {
  test("정적 경로는 실제 라우트 파일 경로와 일치한다", () => {
    expect(ROUTES.HOME).toBe("/");
    expect(ROUTES.SEARCH).toBe("/search");
    expect(ROUTES.CREATE_LINK).toBe("/create-link");
    expect(ROUTES.ARCHIVE).toBe("/archive");
    expect(ROUTES.SETTINGS).toBe("/settings");
    expect(ROUTES.LOGIN).toBe("/login");
  });

  test("sharedFolderHref 는 공유 토큰을 params 로 담은 Href 를 만든다", () => {
    expect(sharedFolderHref("abc")).toEqual({
      pathname: "/shared/[token]",
      params: { token: "abc" },
    });
  });

  test("archiveDetailHref 는 id 를 params 로 담은 Href 를 만든다", () => {
    expect(archiveDetailHref("folder-1")).toEqual({
      pathname: "/archive/[id]",
      params: { id: "folder-1" },
    });
  });

  // 폴더명을 함께 넘기면 상세 헤더가 그 이름을 타이틀로 쓴다(홈·링크 상세에서 진입 시).
  test("archiveDetailHref 는 폴더명을 함께 담는다", () => {
    expect(archiveDetailHref("3", "디자인")).toEqual({
      pathname: "/archive/[id]",
      params: { id: "3", name: "디자인" },
    });
  });

  test("moveLinksHref 는 링크 id 를 쉼표로 이어 붙인다", () => {
    expect(moveLinksHref([42, 43])).toEqual({
      pathname: "/move-links",
      params: { ids: "42,43" },
    });
  });

  // 원래 폴더를 알면 시트가 그 폴더를 미리 골라둔 채로 열린다.
  test("moveLinksHref 는 현재 폴더를 함께 담는다", () => {
    expect(moveLinksHref([42], "7")).toEqual({
      pathname: "/move-links",
      params: { ids: "42", folderId: "7" },
    });
  });

  test("linkDetailHref 는 id 를 params 로 담은 Href 를 만든다", () => {
    expect(linkDetailHref("link-1")).toEqual({
      pathname: "/link/[id]",
      params: { id: "link-1" },
    });
  });

  test("공유 URL 을 로그인 후 저장 시트로 잇는 인계 경로는 라우터가 건드리지 못하는 16진수로 나른다", () => {
    const url = "https://toss.tech/a?b=1&c=2";

    expect(shareLoginHandoffPath(url)).toBe(
      `login?next=create-link&share=${encodeSharedUrl(url)}`,
    );
    expect(encodeSharedUrl(url)).toMatch(/^[0-9a-f]+$/);
  });

  test("공유 URL 인코딩은 &·%·한글·해시를 그대로 되살린다", () => {
    for (const url of [
      "https://www.youtube.com/watch?v=abc&t=10s",
      "https://example.com/?q=100%25&x=a+b#frag",
      "https://ko.wikipedia.org/wiki/대한민국",
    ]) {
      expect(decodeSharedUrl(encodeSharedUrl(url))).toBe(url);
    }
  });

  test("공유 URL 파라미터가 문자열이 아니거나 16진수가 아니면 null 이다", () => {
    expect(decodeSharedUrl(undefined)).toBeNull();
    expect(decodeSharedUrl(["61", "62"])).toBeNull();
    expect(decodeSharedUrl("zz")).toBeNull();
    expect(decodeSharedUrl("")).toBeNull();
  });

  // 공유 텍스트에 저장 가능한 URL 이 없을 때 "앱에서 직접 입력" 이 여는 경로.
  // 입력칸은 앱 전용 링크도 받으므로, 웹 주소가 아닌 원문(메모·Wi-Fi QR 등)을 채우면 그대로 저장될 수 있다.
  test("createLinkHandoffPath 는 웹 주소로 보정되는 한 토큰만 share 로 프리필하고, 아니면 빈 저장 시트를 연다", () => {
    expect(createLinkHandoffPath("  naver.com  ")).toBe(
      `create-link?share=${encodeSharedUrl("naver.com")}`,
    );
    for (const text of [
      "ftp://files.example.com/a",
      "todo:장보기",
      "WIFI:S:x;T:WPA;P:secret123;;",
      "이건 링크가 아니에요",
      "",
    ]) {
      expect(createLinkHandoffPath(text)).toBe("create-link");
    }
  });

  // 받는 쪽 웹 라우트 src/app/shared/[token].tsx 와 맞춘 주소.
  test("sharedFolderUrl 은 웹 공유 폴더 주소를 만든다", () => {
    expect(sharedFolderUrl("k3Jx9QmZ0rT7vB2n")).toBe(
      "https://link-ding-dong.com/shared/k3Jx9QmZ0rT7vB2n",
    );
  });
});
