import { render, screen, userEvent } from "@testing-library/react-native";
import { View } from "react-native";

import { BellOffIcon } from "../icon/BellOffIcon";
import { InlineNotice, type InlineNoticeProps } from "./InlineNotice";

const MESSAGE = "기기 알림이 꺼져 있어 앱 푸시를 받을 수 없어요.";

describe("InlineNotice", () => {
  test("메시지와 액션 버튼을 렌더하고, 버튼을 누르면 onPress 를 부른다", async () => {
    const user = userEvent.setup();
    const onPress = jest.fn();
    await render(
      <InlineNotice
        icon={<BellOffIcon />}
        message={MESSAGE}
        action={{ label: "설정 열기", onPress }}
      />,
    );
    expect(screen.getByText(MESSAGE)).toBeOnTheScreen();

    await user.press(screen.getByRole("button", { name: "설정 열기" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test("icon 으로 넘긴 요소를 그대로 렌더한다", async () => {
    await render(
      <InlineNotice icon={<View testID="notice-icon" />} message={MESSAGE} />,
    );
    expect(screen.getByTestId("notice-icon")).toBeOnTheScreen();
  });

  test("icon 은 요소만 받는다 — 문자열은 네이티브에서 View 아래 텍스트 오류를 낸다", () => {
    const props: InlineNoticeProps = {
      message: MESSAGE,
      // @ts-expect-error 문자열 아이콘은 타입에서 막는다
      icon: "🔕",
    };
    expect(props.message).toBe(MESSAGE);
  });

  test("action 이 없으면 버튼을 렌더하지 않는다", async () => {
    await render(<InlineNotice icon={<BellOffIcon />} message={MESSAGE} />);
    expect(screen.getByText(MESSAGE)).toBeOnTheScreen();
    expect(screen.queryByRole("button")).not.toBeOnTheScreen();
  });

  describe("두 줄 · 닫기 변형", () => {
    const TITLE = "보고 있는 페이지를 바로 저장해 보세요";
    const DESCRIPTION =
      "Chrome 확장 프로그램으로 링크 복사 없이 쉽게 저장할 수 있어요";

    test("아이콘 없이 제목과 설명을 렌더한다", async () => {
      await render(<InlineNotice message={TITLE} description={DESCRIPTION} />);
      expect(screen.getByText(TITLE)).toBeOnTheScreen();
      expect(screen.getByText(DESCRIPTION)).toBeOnTheScreen();
    });

    test("닫기를 누르면 onDismiss 를 부른다", async () => {
      const user = userEvent.setup();
      const onDismiss = jest.fn();
      await render(
        <InlineNotice
          message={TITLE}
          description={DESCRIPTION}
          onDismiss={onDismiss}
        />,
      );
      await user.press(screen.getByRole("button", { name: "닫기" }));
      expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    test("닫기가 있으면 카드 안쪽 여백을 유지하고 오른쪽에 닫기 자리를 비운다", async () => {
      await render(
        <InlineNotice
          message={TITLE}
          description={DESCRIPTION}
          onDismiss={jest.fn()}
        />,
      );
      const classNames = String(screen.root?.props.className).split(" ");
      expect(classNames).toEqual(expect.arrayContaining(["p-4", "pr-12"]));
    });

    // 시안 Layout=Stacked(1715:18934): 안내 폭이 440 미만이면 글 아래에 버튼을 쌓는다.
    test("isStackedWhenNarrow 면 좁은 폭에서 글과 버튼을 세로로 쌓는다", async () => {
      await render(
        <InlineNotice
          message={TITLE}
          description={DESCRIPTION}
          action={{ label: "확장 프로그램 설치", onPress: jest.fn() }}
          isStackedWhenNarrow
        />,
      );
      expect(
        screen.getByTestId("inline-notice-body").props.className,
      ).toContain("@max-[376px]:flex-col");
    });

    test("onDismiss 가 없으면 닫기 버튼을 렌더하지 않는다", async () => {
      await render(<InlineNotice message={TITLE} description={DESCRIPTION} />);
      expect(
        screen.queryByRole("button", { name: "닫기" }),
      ).not.toBeOnTheScreen();
    });

    test("닫기 버튼의 터치 영역은 44px 이다(아이콘 20 + hitSlop 12)", async () => {
      await render(
        <InlineNotice
          message={TITLE}
          description={DESCRIPTION}
          onDismiss={jest.fn()}
        />,
      );
      expect(screen.getByRole("button", { name: "닫기" })).toHaveProp(
        "hitSlop",
        12,
      );
    });

    test("액션은 36px Action Button 으로 렌더하고, 누르면 onPress 를 부른다", async () => {
      const user = userEvent.setup();
      const onPress = jest.fn();
      await render(
        <InlineNotice
          message={TITLE}
          description={DESCRIPTION}
          action={{ label: "확장 프로그램 설치", onPress }}
          onDismiss={jest.fn()}
        />,
      );
      const button = screen.getByRole("button", { name: "확장 프로그램 설치" });
      // Action Button xsmall 만 터치 44 를 hitSlop 4 로 채운다.
      expect(button).toHaveProp("hitSlop", { top: 4, bottom: 4 });
      await user.press(button);
      expect(onPress).toHaveBeenCalledTimes(1);
    });
  });
});
