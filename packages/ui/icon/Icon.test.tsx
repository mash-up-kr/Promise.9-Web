import { render } from "@testing-library/react-native";
import type { LucideProps } from "lucide-react-native";
import { registerCSS } from "react-native-css/jest";

import { Icon, type IconComponent } from "./Icon";

// 실제 아이콘 라이브러리(lucide 등) 없이 Icon 의 className→color 매핑 로직만 검증하기 위한 스텁.
// 일반 함수 컴포넌트는 ForwardRefExoticComponent(LucideIcon)와 타입이 달라 캐스트한다.
let stubProps: LucideProps | undefined;
function StubIconRender(props: LucideProps) {
  stubProps = props;
  return null;
}
const StubIcon = StubIconRender as unknown as IconComponent;

describe("Icon", () => {
  beforeEach(() => {
    stubProps = undefined;
    registerCSS(`.text-blue-500 { color: #3b82f6; }`);
  });

  test("className 의 색상 토큰이 아이콘의 color prop 으로 전달된다", async () => {
    await render(<Icon iconNode={StubIcon} className="text-blue-500" />);
    expect(stubProps?.color).toBe("#3b82f6");
  });

  test("className 을 생략하면 color prop 을 전달하지 않는다", async () => {
    await render(<Icon iconNode={StubIcon} />);
    expect(stubProps?.color).toBeUndefined();
  });

  // lucide 는 color 를 stroke 로만 넘겨, 네이티브에서 fill="currentColor" 가 검정으로 떨어진다(#237).
  test("fill 이 currentColor 면 className 의 색으로 채운다", async () => {
    await render(
      <Icon
        iconNode={StubIcon}
        className="text-blue-500"
        fill="currentColor"
      />,
    );
    expect(stubProps?.fill).toBe("#3b82f6");
  });

  // 웹은 color 가 prop 으로 오지 않는다 — 브라우저가 해석하도록 currentColor 를 그대로 둔다.
  test("매핑된 색이 없으면 currentColor 를 그대로 전달한다", async () => {
    await render(<Icon iconNode={StubIcon} fill="currentColor" />);
    expect(stubProps?.fill).toBe("currentColor");
  });

  test("fill 을 생략하면 fill prop 을 전달하지 않는다", async () => {
    await render(<Icon iconNode={StubIcon} className="text-blue-500" />);
    expect(stubProps).not.toHaveProperty("fill");
  });

  test("currentColor 가 아닌 fill 은 그대로 전달한다", async () => {
    await render(
      <Icon iconNode={StubIcon} className="text-blue-500" fill="none" />,
    );
    expect(stubProps?.fill).toBe("none");
  });

  test("size 를 생략하면 기본 18 이 적용된다", async () => {
    await render(<Icon iconNode={StubIcon} />);
    expect(stubProps?.size).toBe(18);
  });

  // Figma Icon 세트 규칙: 선 1.5 를 크기와 무관하게 유지한다(#236).
  test("strokeWidth 를 생략하면 크기와 무관한 1.5 가 적용된다", async () => {
    await render(<Icon iconNode={StubIcon} size={16} />);
    expect(stubProps?.strokeWidth).toBe(1.5);
    expect(stubProps?.absoluteStrokeWidth).toBe(true);
  });

  test("size·strokeWidth 등 lucide props 는 그대로 전달된다", async () => {
    await render(<Icon iconNode={StubIcon} size={32} strokeWidth={1.5} />);
    expect(stubProps?.size).toBe(32);
    expect(stubProps?.strokeWidth).toBe(1.5);
  });
});
