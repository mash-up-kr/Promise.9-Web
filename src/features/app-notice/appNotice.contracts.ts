import { z } from "zod";

// 버전 문자열 상한 — 기준 파일이 잘못 채워졌을 때 긴 값을 그대로 화면에 올리지 않는다.
const MAX_VERSION_LENGTH = 32;

const platformReleaseSchema = z.object({
  /** 스토어에 올라가 있는 최신 버전. 심사 통과·출시가 끝난 뒤에 올린다. */
  latestVersion: z.string().min(1).max(MAX_VERSION_LENGTH),
  /** 이 버전보다 낮으면 차단 안내를 띄운다. 구버전을 더는 받을 수 없을 때만 올린다. */
  minSupportedVersion: z.string().min(1).max(MAX_VERSION_LENGTH),
});

/** 후기(인앱 리뷰) 요청 정책. 비운 필드는 앱 기본값(`REVIEW_PROMPT`)을 쓴다. */
const reviewPolicySchema = z
  .object({
    /** false 면 배포 없이 후기 요청을 멈춘다. */
    enabled: z.boolean(),
    minSaveCount: z.number().int().positive(),
    cooldownDays: z.number().int().positive(),
  })
  .partial();

/** 리마인드 알림 사전 안내 시트 정책. */
const notificationPromptSchema = z
  .object({
    /** true 면 iOS 에서 버튼을 `계속` 하나로 줄인다. */
    iosSingleButton: z.boolean(),
  })
  .partial();

/** 첫 진입 튜토리얼. 비우면 앱 기본값(`TUTORIAL_LINK_URL`)을 쓴다 — 게시물이 지워지면 웹 릴리즈로 바꾼다. */
const tutorialSchema = z
  .object({ linkUrl: z.url({ protocol: /^https$/ }) })
  .partial();

/**
 * `public/app-release.json` 의 계약 — 서버가 아니라 **우리가 정한** 파일이다.
 * 웹 배포에 실려 `https://link-ding-dong.com/app-release.json` 로 서빙되고, 앱이 실행마다 읽는다.
 */
export const appReleaseSchema = z.object({
  ios: platformReleaseSchema,
  android: platformReleaseSchema,
  // 이 블록의 오타가 업데이트 안내까지 지우면 안 되고, 끄려던 스위치가 열려서도 안 된다 —
  // 깨져 있으면 후기 요청만 멈춘다(없으면 앱 기본값).
  review: reviewPolicySchema.optional().catch({ enabled: false }),
  // 깨져 있으면 기본 두 버튼으로 동작한다 — 업데이트 안내에 영향 없게.
  notificationPrompt: notificationPromptSchema.optional().catch(undefined),
  tutorial: tutorialSchema.optional().catch(undefined),
});

export type AppRelease = z.infer<typeof appReleaseSchema>;
export type PlatformRelease = z.infer<typeof platformReleaseSchema>;
