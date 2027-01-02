import { Text } from "@promise9/ui/text/Text";
import type { PropsWithChildren, ReactNode } from "react";
import { View } from "react-native";
import { AI_SUMMARY_MOTION as M } from "../link.constants";
import type { MotionProps } from "./AiSummaryMotion";

// 웹은 시안 그대로 CSS 로 그린다(2027-01-01 결정, 비교 시안 A안): 테두리 빛은 회전하는 conic-gradient,
// 빛 띠는 background-clip:text 그라데이션 이동, 완료 전환은 mask-position 이동.
// @react-native-masked-view 의 웹 구현은 children 을 그리지 않는 스텁이라 네이티브 구현을 쓸 수 없다.
const MOTION_CSS = `
.ai-summary-ring{position:absolute;inset:0;border-radius:20px;padding:1px;overflow:hidden;pointer-events:none;-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
.ai-summary-ring-still{background:${M.ringColor}}
.ai-summary-glow{position:absolute;left:50%;top:50%;width:150%;aspect-ratio:1;transform:translate(-50%,-50%);background:conic-gradient(from 0deg,${M.glowFrom},#ffce54 9%,${M.glowTo} 18%,transparent 42%,transparent 85%,${M.glowFrom});animation:ai-summary-spin ${M.glowCycleMs}ms linear infinite}
@keyframes ai-summary-spin{to{transform:translate(-50%,-50%) rotate(360deg)}}
.ai-summary-flip{display:flex;animation:ai-summary-flip ${M.sparkleCycleMs}ms ease-in-out infinite}
@keyframes ai-summary-flip{0%{transform:perspective(400px) rotateY(0)}${((M.sparkleTurnMs / M.sparkleCycleMs) * 100).toFixed(2)}%,100%{transform:perspective(400px) rotateY(360deg)}}
@keyframes ai-summary-band{from{background-position:100% 0}to{background-position:-100% 0}}
.ai-summary-reveal{display:flex;flex-direction:column;-webkit-mask-image:linear-gradient(to bottom,#000 0%,#000 33.33%,transparent 50%);mask-image:linear-gradient(to bottom,#000 0%,#000 33.33%,transparent 50%);-webkit-mask-size:100% 300%;mask-size:100% 300%;-webkit-mask-position:0 0;mask-position:0 0;animation:ai-summary-reveal ${M.revealMs}ms cubic-bezier(.2,0,0,1) ${M.revealDelayMs}ms backwards}
@keyframes ai-summary-reveal{from{-webkit-mask-position:0 100%;mask-position:0 100%}}
`;

// React 19 는 href · precedence 가 있는 <style> 을 head 로 올리고 한 번만 넣는다.
function MotionStyle() {
  return (
    <style href="ai-summary-motion" precedence="default">
      {MOTION_CSS}
    </style>
  );
}

export function GlowBorder({ isAnimated }: MotionProps) {
  return (
    <>
      <MotionStyle />
      <div
        aria-hidden
        className={`ai-summary-ring ${isAnimated ? "" : "ai-summary-ring-still"}`}
      >
        {isAnimated ? <span className="ai-summary-glow" /> : null}
      </div>
    </>
  );
}

export function SpinningSparkle({
  isAnimated,
  children,
}: PropsWithChildren<MotionProps>) {
  if (!isAnimated) return <View>{children}</View>;
  return (
    <>
      <MotionStyle />
      <div className="ai-summary-flip">{children}</div>
    </>
  );
}

// 빛 띠는 Tailwind 유틸로 준다 — Text 의 기본 글자색 유틸을 tailwind-merge 가 text-transparent 로 바꿔 준다.
// 클래스명은 Tailwind 스캐너가 정적으로 읽어야 해서 리터럴로 둔다. #9e9ea5 = --color-text-neutral.
export function ShineText({
  isAnimated,
  children,
}: MotionProps & { children: string }) {
  if (!isAnimated) {
    return (
      <Text
        variant="heading-3-medium"
        className="text-text-neutral"
        numberOfLines={1}
      >
        {children}
      </Text>
    );
  }
  return (
    <>
      <MotionStyle />
      <Text
        variant="heading-3-medium"
        className="animate-[ai-summary-band_1.6s_linear_infinite] bg-[linear-gradient(90deg,#9e9ea5_0%,#9e9ea5_37.5%,#f2f2f4_50%,#9e9ea5_62.5%,#9e9ea5_100%)] bg-size-[200%_100%] bg-clip-text text-transparent"
        numberOfLines={1}
      >
        {children}
      </Text>
    </>
  );
}

export function RevealMask({
  isAnimated,
  children,
}: MotionProps & { children: ReactNode }) {
  if (!isAnimated) return children;
  return (
    <>
      <MotionStyle />
      <div className="ai-summary-reveal">{children}</div>
    </>
  );
}
