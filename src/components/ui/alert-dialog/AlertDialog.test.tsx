import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, NativeModules } from "react-native";

import { AlertDialog, AlertDialogButton } from "./AlertDialog";

const isReduceMotionEnabled = jest.mocked(
  AccessibilityInfo.isReduceMotionEnabled,
);

afterEach(() => {
  isReduceMotionEnabled.mockImplementation(() => Promise.resolve(false));
});

async function renderDialog(
  overrides: Partial<{
    isOpen: boolean;
    onClose: () => void;
    onCancel: () => void;
    onDelete: () => void;
    closeOnOverlayClick: boolean;
  }> = {},
) {
  const props = {
    isOpen: true,
    onClose: jest.fn(),
    onCancel: jest.fn(),
    onDelete: jest.fn(),
    ...overrides,
  };
  await render(
    <AlertDialog
      isOpen={props.isOpen}
      onClose={props.onClose}
      closeOnOverlayClick={props.closeOnOverlayClick}
      title="폴더를 삭제할까요?"
      description="링크 5개도 함께 삭제돼요."
      actions={
        <>
          <AlertDialogButton
            variant="secondary"
            label="취소"
            onPress={props.onCancel}
          />
          <AlertDialogButton
            variant="destructive"
            label="폴더 삭제"
            onPress={props.onDelete}
          />
        </>
      }
    />,
  );
  return props;
}

describe("AlertDialog", () => {
  test("isOpen 이 false 면 아무것도 렌더하지 않는다", async () => {
    await renderDialog({ isOpen: false });
    expect(screen.queryByText("폴더를 삭제할까요?")).toBeNull();
  });

  test("isOpen 이 true 면 타이틀·본문·액션을 렌더한다", async () => {
    await renderDialog();
    expect(screen.getByText("폴더를 삭제할까요?")).toBeOnTheScreen();
    expect(screen.getByText("링크 5개도 함께 삭제돼요.")).toBeOnTheScreen();
    expect(screen.getByText("취소")).toBeOnTheScreen();
    expect(screen.getByText("폴더 삭제")).toBeOnTheScreen();
  });

  test("액션 버튼을 누르면 해당 onPress 가 호출된다", async () => {
    const { onCancel, onDelete } = await renderDialog();
    fireEvent.press(screen.getByText("폴더 삭제"));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  test("액션은 기본으로 가로 한 줄에 둔다", async () => {
    await renderDialog();
    expect(screen.getByTestId("alert-dialog-actions").props.className).toBe(
      "w-full flex-row gap-2",
    );
  });

  test("가로 배치의 버튼은 남는 폭을 나눠 갖는다", async () => {
    await renderDialog();
    expect(
      screen.getByRole("button", { name: "취소" }).props.className,
    ).toContain("flex-1");
  });

  // 세로로 쌓은 버튼에 flex-1 을 주면 네이티브에서 높이가 무너져 글자가 잘린다(기기 확인).
  test("actionsLayout 이 column 이면 액션을 세로로 쌓고 버튼 높이를 그대로 둔다", async () => {
    await render(
      <AlertDialog
        isOpen
        onClose={jest.fn()}
        title="바꾼 제목을 저장할까요?"
        actionsLayout="column"
        actions={
          <AlertDialogButton
            variant="primary"
            label="저장"
            onPress={jest.fn()}
          />
        }
      />,
    );
    expect(screen.getByTestId("alert-dialog-actions").props.className).toBe(
      "w-full gap-2",
    );
    expect(
      screen.getByRole("button", { name: "저장" }).props.className,
    ).not.toContain("flex-1");
  });

  test("backdrop 을 누르면 onClose 가 호출된다", async () => {
    const { onClose } = await renderDialog();
    fireEvent.press(
      screen.getByRole("button", {
        name: "닫기",
        includeHiddenElements: true,
      }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // 닫을 수 없는 대화상자에서 아무 일도 안 하는 '닫기' 버튼이 스크린리더에 읽히면 안 된다.
  test("closeOnOverlayClick=false 면 backdrop 이 '닫기' 버튼으로 잡히지 않는다", async () => {
    await renderDialog({ closeOnOverlayClick: false });
    expect(
      screen.queryByRole("button", {
        name: "닫기",
        includeHiddenElements: true,
      }),
    ).toBeNull();
  });

  test("disabled 인 액션 버튼은 눌러도 onPress 가 호출되지 않는다", async () => {
    const onPress = jest.fn();
    await render(
      <AlertDialogButton
        label="로그아웃"
        variant="primary"
        onPress={onPress}
        disabled
      />,
    );
    fireEvent.press(screen.getByText("로그아웃"));
    expect(onPress).not.toHaveBeenCalled();
  });

  test("동작 줄이기 설정을 읽기 전에는 등장 애니메이션을 시작하지 않는다", async () => {
    const { NativeAnimatedModule } = NativeModules;
    let resolveSetting!: (isEnabled: boolean) => void;
    isReduceMotionEnabled.mockReturnValue(
      new Promise((resolve) => {
        resolveSetting = resolve;
      }),
    );
    NativeAnimatedModule.startAnimatingNode.mockClear();
    await renderDialog();
    expect(NativeAnimatedModule.startAnimatingNode).not.toHaveBeenCalled();

    await act(async () => {
      resolveSetting(false);
    });
    expect(NativeAnimatedModule.startAnimatingNode).toHaveBeenCalled();
  });

  test("동작 줄이기가 켜져 있으면 등장 애니메이션 없이 바로 그린다", async () => {
    isReduceMotionEnabled.mockResolvedValue(true);
    const { NativeAnimatedModule } = NativeModules;
    const dialog = (isOpen: boolean) => (
      <AlertDialog
        isOpen={isOpen}
        onClose={jest.fn()}
        title="폴더를 삭제할까요?"
        actions={null}
      />
    );
    // 화면에 놓일 때 읽어 둔 설정을 열릴 때 쓴다.
    const { rerender } = await render(dialog(false));
    NativeAnimatedModule.startAnimatingNode.mockClear();
    await rerender(dialog(true));

    expect(screen.getByText("폴더를 삭제할까요?")).toBeOnTheScreen();
    expect(NativeAnimatedModule.startAnimatingNode).not.toHaveBeenCalled();
  });
});
