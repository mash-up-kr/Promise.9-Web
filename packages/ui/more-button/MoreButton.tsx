import { Ellipsis } from "lucide-react-native";
import { Pressable } from "react-native";

import { Icon } from "../icon/Icon";
import { tv } from "../lib/tv";

// Figma "More Button": 20 원형 gray-600 + 12 ellipsis.
const moreButtonStyles = tv({
  base: [
    "size-5 items-center justify-center rounded-full bg-gray-600",
    // 키보드로 옮겨 갈 수 있게 감춰도 DOM 에 남기고, 보이지 않는 동안은 누르기를 뒤로 흘려보낸다.
    "pointer-events-none opacity-0",
    "group-hover:pointer-events-auto group-hover:opacity-100",
    "group-has-[:focus-visible]:pointer-events-auto group-has-[:focus-visible]:opacity-100",
  ],
});

export interface MoreButtonProps {
  /** 무엇의 메뉴인지 밝혀야 하므로 라벨은 호출부가 정한다("폴더 메뉴 열기" 등). */
  accessibilityLabel: string;
  onPress: () => void;
  className?: string;
}

/**
 * 컨텍스트 메뉴를 여는 "..." 버튼 — 웹에서 포인터를 올렸거나 키보드 포커스가 있을 때만 보인다(모바일은 롱프레스).
 * 감싸는 행·카드에 `group` 이 있어야 한다.
 */
export function MoreButton({
  accessibilityLabel,
  onPress,
  className,
}: MoreButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      className={moreButtonStyles({ class: className })}
    >
      <Icon
        iconNode={Ellipsis}
        size={12}
        strokeWidth={0.75}
        className="text-icon-strong"
      />
    </Pressable>
  );
}
