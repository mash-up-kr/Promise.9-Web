export const REMINDER_PROMPT_COPY = {
  title: "저장한 링크, 잊지 않도록\n푸시로 알려드릴까요?",
  description: "리마인드를 켠 링크는 정한 날짜에 알려드려요.",
  emailOnDescription:
    "리마인드를 켠 링크는 정한 날짜에 알려드려요.\n푸시를 끄면 메일로만 보내드려요.",
  primary: "푸시 알림 받기",
  secondary: "나중에 할게요",
  emailOnSecondary: "메일로만 받을게요",
  // 기준 파일의 iosSingleButton 으로 버튼을 하나로 줄일 때의 문구.
  singleButtonTitle: "저장한 링크, 잊지 않도록\n푸시로 알려드려요",
  singleButton: "계속",
} as const;

export const EXAMPLE_CARD_COPY = {
  appName: "링띵동",
  title: "저장해둔 링크 지금 볼까요?",
  time: "지금",
} as const;

// 장소 · AI · 운동 · 코디 · 재테크
export const EXAMPLE_TITLES = [
  "성수동 브런치 카페 7곳",
  "업무 줄여 주는 AI 프롬프트",
  "하루 15분 홈트 루틴",
  "가을 출근룩 코디 10가지",
  "사회초년생 ETF 시작 가이드",
] as const;

export const EXAMPLE_MOTION = {
  /** 한 제목을 보여 주는 시간 + 위로 밀리는 시간. */
  holdMs: 1500,
  slideMs: 350,
  rounds: 3,
  /** 시트가 뜬 뒤 카드가 나타나기까지. */
  appearDelayMs: 300,
  appearSlidePx: 16,
  appearSlideMs: 500,
  appearFadeMs: 350,
} as const;
