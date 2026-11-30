import { expect, test } from "./fixtures";

/**
 * 공유 폴더 열람 웹 런타임 스모크 — 열람과 열람 불가 화면이 실제 브라우저에서 그려지는지 본다.
 * 보호 라우트는 아니지만 ./fixtures 를 쓴다(로그인 상태로 연다). 비로그인 진입은
 * rootLayoutAuthGate.test 가 지킨다. 응답은 라우트에서 고정한다.
 */
const sharedFolderResponse = {
  success: true,
  data: {
    folderName: "E2E 공유 폴더",
    color: "#61a8ef",
    sharedAt: "2026-11-09T00:00:00.000Z",
    links: [
      {
        linkId: 1,
        url: "https://example.com/article",
        title: "E2E 공유 링크",
        source: "example.com",
        thumbnailUrl: null,
        savedAt: "2026-11-01T00:00:00.000Z",
      },
    ],
    pagination: { nextCursor: null, hasNext: false, limit: 30 },
  },
};

const unavailableResponse = {
  success: false,
  error: {
    code: 404,
    errorCode: 920004,
    message: "공유되지 않았거나 공유가 끝난 폴더입니다.",
    timestamp: "2026-11-27T00:00:00.000Z",
  },
};

test.beforeEach(async ({ page }) => {
  await page.route(/\/shared-folders\/[^/?]+/, (route) => {
    const token = new URL(route.request().url()).pathname.split("/").pop();
    if (token === "gone") {
      return route.fulfill({ status: 404, json: unavailableResponse });
    }
    return route.fulfill({ json: sharedFolderResponse });
  });
});

test("공유 폴더의 이름과 링크를 보여준다", async ({ page }) => {
  await page.goto("/shared/e2e-token");

  await expect(page.getByText("E2E 공유 폴더")).toBeVisible();
  await expect(page.getByText("E2E 공유 링크")).toBeVisible();
});

test("공유가 끝난 폴더는 열람 불가 안내를 보여준다", async ({ page }) => {
  await page.goto("/shared/gone");

  await expect(page.getByText("더 이상 열람할 수 없는 폴더예요")).toBeVisible();
  await expect(page.getByRole("button", { name: "홈으로 이동" })).toBeVisible();
});
