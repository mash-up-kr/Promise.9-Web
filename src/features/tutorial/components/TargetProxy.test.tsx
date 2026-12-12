import { fireEvent, render, screen } from "@testing-library/react-native";

import { runTutorialTargetAction } from "../tutorialTargets";
import { TargetProxy } from "./TargetProxy";

jest.mock("../tutorialTargets", () => ({ runTutorialTargetAction: jest.fn() }));

it("화면 읽기에 대상 이름의 버튼으로 읽히고, 실행하면 대상의 동작을 부른다", async () => {
  await render(
    <TargetProxy
      targetKey="plus"
      label="링크 추가"
      rect={{ x: 10, y: 20, width: 30, height: 40 }}
    />,
  );

  const proxy = screen.getByRole("button", { name: "링크 추가" });
  fireEvent(proxy, "accessibilityAction", {
    nativeEvent: { actionName: "activate" },
  });

  expect(runTutorialTargetAction).toHaveBeenCalledWith("plus");
});

it("iOS 화면 읽기의 두 번 탭도 대상의 동작을 부른다", async () => {
  await render(
    <TargetProxy
      targetKey="save"
      label="저장"
      rect={{ x: 0, y: 0, width: 10, height: 10 }}
    />,
  );

  fireEvent(screen.getByRole("button", { name: "저장" }), "accessibilityTap");

  expect(runTutorialTargetAction).toHaveBeenCalledWith("save");
});
