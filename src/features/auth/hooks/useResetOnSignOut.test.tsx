import { act, renderHook, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import {
  SnackbarProvider,
  useSnackbar,
} from "@/components/ui/snackbar/SnackbarProvider";
import { clearTutorialStage } from "@/features/tutorial/tutorialStorage";
import { resetTutorial } from "@/features/tutorial/tutorialStore";
import { resetTutorialGate } from "@/features/tutorial/useTutorialGate";
import { queryClient } from "@/lib/queryClient";

import type { AuthGateStatus } from "./useAuthGate";
import { useResetOnSignOut } from "./useResetOnSignOut";

jest.mock("@/features/tutorial/tutorialStorage", () => ({
  clearTutorialStage: jest.fn(),
}));
jest.mock("@/features/tutorial/tutorialStore", () => ({
  resetTutorial: jest.fn(),
}));
jest.mock("@/features/tutorial/useTutorialGate", () => ({
  resetTutorialGate: jest.fn(),
}));

const DEVICE_KEY = ["device"];
const ACCOUNT_KEY = ["user", "notification-settings"];

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 375, height: 812 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <SnackbarProvider>{children}</SnackbarProvider>
    </SafeAreaProvider>
  );
}

async function renderWithStatus(status: AuthGateStatus) {
  return renderHook(
    ({ status }: { status: AuthGateStatus }) => {
      useResetOnSignOut(status);
      return useSnackbar();
    },
    { initialProps: { status }, wrapper: Wrapper },
  );
}

beforeEach(async () => {
  jest.clearAllMocks();
  queryClient.clear();
  await queryClient.prefetchQuery({
    queryKey: DEVICE_KEY,
    queryFn: () => "granted",
    meta: { keepOnSignOut: true },
  });
  queryClient.setQueryData(ACCOUNT_KEY, { isPushEnabled: true });
});

afterAll(() => queryClient.clear());

test("로그인된 상태에서 세션이 끊기면 이전 계정의 캐시만 비우고 기기 캐시는 남긴다", async () => {
  const { rerender } = await renderWithStatus("authenticated");

  await rerender({ status: "unauthenticated" });

  expect(queryClient.getQueryData(ACCOUNT_KEY)).toBeUndefined();
  expect(queryClient.getQueryData(DEVICE_KEY)).toBe("granted");
});

test("세션이 끊기면 진행 중인 튜토리얼과 기기 진행 기록을 지운다", async () => {
  const { rerender } = await renderWithStatus("authenticated");

  await rerender({ status: "unauthenticated" });

  expect(resetTutorial).toHaveBeenCalledTimes(1);
  expect(resetTutorialGate).toHaveBeenCalledTimes(1);
  expect(clearTutorialStage).toHaveBeenCalledTimes(1);
});

// 루트 Stack 밖에 그려져 로그인 화면 위에 남는다 — [설정] 같은 보호 화면 버튼은 눌러도 들어가지 못한다.
test("세션이 끊기면 떠 있던 스낵바를 닫는다", async () => {
  const { result, rerender } = await renderWithStatus("authenticated");
  await act(async () => {
    result.current.show({ message: "알림이 꺼져 있어요" });
  });
  expect(screen.getByText("알림이 꺼져 있어요")).toBeOnTheScreen();

  await rerender({ status: "unauthenticated" });

  expect(screen.queryByText("알림이 꺼져 있어요")).not.toBeOnTheScreen();
});

// 탈퇴의 토큰 없음 경로처럼 세션을 끝내며 띄운 안내는 전환보다 먼저 뜬다.
test("세션을 끝내며 띄운 안내(keepOnSignOut)는 닫지 않는다", async () => {
  const { result, rerender } = await renderWithStatus("authenticated");
  await act(async () => {
    result.current.show({ message: "세션이 만료됐어요", keepOnSignOut: true });
  });

  await rerender({ status: "unauthenticated" });

  expect(screen.getByText("세션이 만료됐어요")).toBeOnTheScreen();
});

test("앱을 처음 켜서 로그인 안 된 상태로 확인되면 아무것도 지우지 않는다", async () => {
  const { result, rerender } = await renderWithStatus("checking");
  await act(async () => {
    result.current.show({ message: "세션이 만료됐어요" });
  });

  await rerender({ status: "unauthenticated" });

  expect(queryClient.getQueryData(ACCOUNT_KEY)).toEqual({
    isPushEnabled: true,
  });
  expect(screen.getByText("세션이 만료됐어요")).toBeOnTheScreen();
});

test("로그인하거나 토큰이 회전돼도 비우지 않는다", async () => {
  const { rerender } = await renderWithStatus("unauthenticated");

  await rerender({ status: "authenticated" });
  await rerender({ status: "authenticated" });

  expect(queryClient.getQueryData(ACCOUNT_KEY)).toEqual({
    isPushEnabled: true,
  });
});
