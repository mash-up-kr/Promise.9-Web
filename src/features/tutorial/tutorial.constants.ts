// 링띵동 사용법 소개 게시물. avpt 쿼리(공유자 식별 토큰일 수 있음)를 뺀 정규 주소 — app-release.json 의 tutorial.linkUrl 이 덮어쓴다.
export const TUTORIAL_LINK_URL = "https://www.instagram.com/p/DgPUUjqGECQ/";

// 시간 행이 막혀 있어 지금 시각을 그대로 쓰면 새벽 가입자는 새벽에 알림을 받는다.
export const TUTORIAL_REMINDER_TIME = { hour: 9, minute: 0 } as const;

export const TUTORIAL_STEP_COUNT = 5;

export type TutorialTargetKey =
  | "plus"
  | "reminderToggle"
  | "reminderCard"
  | "dice"
  | "save"
  | "recentCard";

export type BubblePlacement =
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

export interface TutorialStepConfig {
  title: string;
  description: string;
  placement: BubblePlacement;
  /** 밝게 보여 주고 말풍선이 붙는 영역. */
  highlight: TutorialTargetKey;
  /** 터치를 받는 영역. 생략하면 highlight 와 같다. */
  touch?: TutorialTargetKey;
  /** 화면 읽기가 터치 영역을 읽는 이름. */
  targetLabel: string;
  /** 대상 바깥으로 링을 넓히는 폭과 대상 모서리 반경 — 시안 링 값. */
  ringPadding: number;
  targetRadius: number;
}

export const TUTORIAL_STEPS: Record<1 | 2 | 3 | 4 | 5, TutorialStepConfig> = {
  1: {
    title: "+를 눌러 링크를 저장해 보세요",
    description: "링띵동 사용법 게시물로 연습해요",
    placement: "top-center",
    highlight: "plus",
    targetLabel: "링크 추가",
    ringPadding: 6,
    targetRadius: 20,
  },
  2: {
    title: "리마인드를 켜 보세요",
    description: "정한 날짜에 이 링크를 다시 알려드려요",
    placement: "top-right",
    highlight: "reminderToggle",
    targetLabel: "리마인드 켜기",
    ringPadding: 6,
    targetRadius: 12,
  },
  3: {
    title: "주사위는 랜덤 날짜예요",
    description: "눌러서 리마인드 날짜를 정해 보세요",
    placement: "top-right",
    highlight: "reminderCard",
    touch: "dice",
    targetLabel: "랜덤 날짜",
    ringPadding: 4,
    targetRadius: 20,
  },
  4: {
    title: "저장을 눌러 주세요",
    description: "정한 날짜에 다시 알려드릴게요",
    placement: "bottom-right",
    highlight: "save",
    targetLabel: "저장",
    ringPadding: 6,
    targetRadius: 22,
  },
  5: {
    title: "저장한 링크는 여기 모여요",
    description: "눌러서 저장한 내용을 확인해 보세요",
    placement: "bottom-left",
    highlight: "recentCard",
    targetLabel: "저장한 링크 열기",
    ringPadding: 6,
    targetRadius: 16,
  },
};

// 3단계에서 주사위를 한 번 굴린 뒤의 말풍선 — [다음]이 나타난다.
export const TUTORIAL_ROLLED_COPY = {
  title: "마음에 들 때까지 굴려 보세요",
  description: "날짜가 정해지면 [다음]을 눌러 주세요",
} as const;

// 3단계 터치 링(주사위) — 카드 링과 따로 그린다.
export const TUTORIAL_TOUCH_RING = { padding: 6, radius: 18 } as const;
