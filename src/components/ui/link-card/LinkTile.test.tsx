import type { Link } from "@shared/types/link.types";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { LinkTile } from "./LinkTile";

// 어떤 글리프를 그리는지 보려고 해당 아이콘만 testID 스텁으로 바꾼다.
jest.mock("lucide-react-native", () => {
  const { createElement } = require("react");
  const { View } = require("react-native");
  return {
    ...jest.requireActual("lucide-react-native"),
    Check: (props: object) =>
      createElement(View, { ...props, testID: "icon-check" }),
  };
});

const DAY_MS = 24 * 60 * 60 * 1000;

const link: Link = {
  linkId: 1,
  title: "Obsidian CEO가 직접 만든 옵시디언 스킬",
  source: "example.com",
  representativeTag: {
    tagId: 3,
    name: "개발",
    sourceType: "ai",
    sortOrder: null,
  },
  thumbnailUrl: null,
  savedAt: new Date(Date.now() - 3 * DAY_MS).toISOString(),
};

describe("LinkTile", () => {
  test("제목·태그·저장 시기를 보여준다", async () => {
    await render(<LinkTile link={link} />);

    expect(screen.getByText(link.title)).toBeOnTheScreen();
    expect(screen.getByText("개발")).toBeOnTheScreen();
    expect(screen.getByText("3일 전")).toBeOnTheScreen();
  });

  // 홈·검색 시안은 Content Card 의 Meta 라인을 끈 인스턴스를 쓴다.
  test("showMeta 가 false 면 태그·저장 시기를 감춘다", async () => {
    await render(<LinkTile link={link} showMeta={false} />);

    expect(screen.getByText(link.title)).toBeOnTheScreen();
    expect(screen.queryByText("개발")).not.toBeOnTheScreen();
    expect(screen.queryByText("3일 전")).not.toBeOnTheScreen();
  });

  test("isSelected 면 선택 표시(체크 뱃지)를 보여준다", async () => {
    await render(<LinkTile link={link} isSelected />);
    expect(
      screen.getByTestId("link-tile-selected-badge", {
        includeHiddenElements: true,
      }),
    ).toBeOnTheScreen();
  });

  // #312 — 체크 그림만으로는 스크린 리더가 무엇을 골랐는지 알 수 없다.
  test.each([
    true,
    false,
  ])("선택 모드에서는 선택 여부(%s)를 버튼 상태로 알린다", async (isSelected) => {
    await render(<LinkTile link={link} isSelected={isSelected} />);
    expect(
      screen.getByRole("button", { name: link.title }).props.accessibilityState
        ?.selected,
    ).toBe(isSelected);
  });

  test("선택 모드가 아니면 선택 상태를 알리지 않는다", async () => {
    await render(<LinkTile link={link} />);
    expect(
      screen.getByRole("button", { name: link.title }).props.accessibilityState
        ?.selected,
    ).toBeUndefined();
  });

  test("체크 뱃지는 스크린 리더에서 숨긴다", async () => {
    await render(<LinkTile link={link} isSelected />);
    expect(screen.queryByTestId("link-tile-selected-badge")).toBeNull();
  });

  // Figma Checkbox/Selected: 12px 체크 · 선 1.8(#236).
  test("선택 뱃지의 체크는 시안 두께(1.8)로 그린다", async () => {
    await render(<LinkTile link={link} isSelected />);
    expect(
      screen.getByTestId("icon-check", { includeHiddenElements: true }).props
        .strokeWidth,
    ).toBe(1.8);
  });

  // #235 — 선택 테두리가 썸네일 바깥에 붙으면 선택하는 순간 그리드가 밀린다.
  test("선택해도 썸네일 영역은 그대로고 테두리는 안쪽 오버레이에 그린다", async () => {
    await render(<LinkTile link={link} />);
    const unselectedClassName = screen.getByTestId("link-tile-thumbnail").props
      .className;

    await render(<LinkTile link={link} isSelected />);
    expect(screen.getByTestId("link-tile-thumbnail").props.className).toBe(
      unselectedClassName,
    );
    const overlayClassName = screen.getByTestId("link-tile-selected-overlay")
      .props.className;
    expect(overlayClassName).toContain("absolute inset-0");
    expect(overlayClassName).toContain("border-2 border-yellow-300");
  });

  test("기본(미선택)에는 선택 표시가 없다", async () => {
    await render(<LinkTile link={link} />);
    expect(
      screen.queryByTestId("link-tile-selected-badge"),
    ).not.toBeOnTheScreen();
  });

  // 그리드가 폭에 맞춰 카드 크기를 정한다 — 썸네일은 시안 비율(160×200)을 유지한다.
  test("width 를 주면 카드와 썸네일이 그 폭에 맞춰진다", async () => {
    await render(<LinkTile link={link} width={170} />);

    expect(screen.getByRole("button", { name: link.title })).toHaveStyle({
      width: 170,
    });
    expect(screen.getByTestId("link-card-thumbnail-placeholder")).toHaveStyle({
      width: 170,
      height: 212.5,
    });
  });

  test("제목 버튼을 누르면 onPress 를 호출한다", async () => {
    const onPress = jest.fn();
    await render(<LinkTile link={link} onPress={onPress} />);

    fireEvent.press(screen.getByRole("button", { name: link.title }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
