import { renderHook } from "@testing-library/react-native";

import {
  runTutorialTargetAction,
  useTutorialTargetAction,
} from "./tutorialTargets";

it("등록한 대상의 최신 동작을 부르고, 화면에서 빠지면 지운다", async () => {
  const first = jest.fn();
  const latest = jest.fn();
  const { rerender, unmount } = await renderHook(
    ({ action }: { action: () => void }) =>
      useTutorialTargetAction("plus", action),
    { initialProps: { action: first } },
  );
  await rerender({ action: latest });

  runTutorialTargetAction("plus");
  expect(first).not.toHaveBeenCalled();
  expect(latest).toHaveBeenCalledTimes(1);

  await unmount();
  runTutorialTargetAction("plus");
  expect(latest).toHaveBeenCalledTimes(1);
});
