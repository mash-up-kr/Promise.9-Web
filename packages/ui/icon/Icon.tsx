import type { LucideIcon, LucideProps } from "lucide-react-native";
import { styled } from "nativewind";

// 아이콘으로 쓸 수 있는 컴포넌트 타입.
// className→color 매핑으로 color 를 주입받는 lucide 아이콘.
export type IconComponent = LucideIcon;

const iconStyleMapping = {
  className: { target: "style", nativeStyleMapping: { color: "color" } },
} as const;

// lucide 는 color 를 stroke 로만 넘겨 네이티브에서 fill="currentColor" 가 검정이 된다 — 매핑된 색으로 채운다.
// 웹은 color 가 prop 으로 오지 않고 브라우저가 currentColor 를 해석하므로 그대로 둔다.
function withCurrentColorFill(IconNode: IconComponent) {
  return function CurrentColorFillIcon(props: LucideProps) {
    if (props.fill === "currentColor" && props.color) {
      return <IconNode {...props} fill={props.color} />;
    }
    return <IconNode {...props} />;
  };
}

const styledIconCache = new WeakMap<IconComponent, IconComponent>();

function getStyledIcon(iconNode: IconComponent): IconComponent {
  let StyledIcon = styledIconCache.get(iconNode);
  if (!StyledIcon) {
    StyledIcon = styled(
      withCurrentColorFill(iconNode),
      iconStyleMapping,
    ) as IconComponent;
    styledIconCache.set(iconNode, StyledIcon);
  }
  return StyledIcon;
}

export interface IconProps extends Omit<LucideProps, "className"> {
  iconNode: IconComponent;
  className?: string;
}

// Figma Icon 세트 규칙(24 그리드 · 선 1.5)은 작은 크기에서도 선을 1.5px 로 유지한다 —
// lucide 기본(2, 크기 비례) 대신 이 값을 기본으로 두고, 시안이 다른 곳만 strokeWidth 를 명시한다.
export function Icon({
  iconNode,
  className,
  size = 18,
  strokeWidth = 1.5,
  absoluteStrokeWidth = true,
  ...props
}: IconProps) {
  const StyledIcon = getStyledIcon(iconNode);
  return (
    <StyledIcon
      className={className}
      size={size}
      strokeWidth={strokeWidth}
      absoluteStrokeWidth={absoluteStrokeWidth}
      {...props}
    />
  );
}
