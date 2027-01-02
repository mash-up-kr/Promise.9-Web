import { expect, test } from "@playwright/test";

/**
 * 스토어에 등록한 공개 주소 스모크 — 로그인하지 않은 브라우저에서 로그인 화면으로 넘어가지 않는지 본다.
 * 지원 URL(App Store)·계정 삭제 URL(Google Play)·개인정보처리방침이 대상이라 ./fixtures(로그인 상태)를 쓰지 않는다.
 */
test("고객지원 페이지는 로그인 없이 열린다", async ({ page }) => {
  await page.goto("/support");

  await expect(page.getByText("2026promise.9@gmail.com").first()).toBeVisible();
  await expect(page).toHaveURL(/\/support$/);
});

test("탈퇴 안내 페이지는 로그인 없이 열린다", async ({ page }) => {
  await page.goto("/settings/withdraw");

  await expect(
    page.getByText("탈퇴는 로그인한 뒤 진행할 수 있어요"),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/withdraw$/);
});

test("개인정보처리방침은 로그인 없이 열린다", async ({ page }) => {
  await page.goto("/settings/privacy");

  await expect(page).toHaveURL(/\/settings\/privacy$/);
  await expect(page.getByText("개인정보처리방침").first()).toBeVisible();
});

const smartAppBanner = 'meta[name="apple-itunes-app"]';

test("iPhone Safari 앱 배너 태그가 우리 앱을 가리킨다", async ({ page }) => {
  await page.goto("/support");

  await expect(page.locator(smartAppBanner)).toHaveAttribute(
    "content",
    "app-id=6808223727",
  );
});

test("공유 폴더로 들어오면 앱 배너 태그를 넣지 않는다", async ({ page }) => {
  await page.goto("/shared/e2e-token");

  await expect(page.locator("#root")).toBeAttached();
  await expect(page.locator(smartAppBanner)).toHaveCount(0);
});
