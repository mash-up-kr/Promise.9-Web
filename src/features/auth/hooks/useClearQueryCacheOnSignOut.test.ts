import { renderHook } from "@testing-library/react-native";

import { queryClient } from "@/lib/queryClient";

import type { AuthGateStatus } from "./useAuthGate";
import { useClearQueryCacheOnSignOut } from "./useClearQueryCacheOnSignOut";

const clear = jest.spyOn(queryClient, "clear");

beforeEach(() => clear.mockClear());

async function renderWithStatus(status: AuthGateStatus) {
  return renderHook(
    ({ status }: { status: AuthGateStatus }) =>
      useClearQueryCacheOnSignOut(status),
    { initialProps: { status } },
  );
}

test("로그인된 상태에서 세션이 끊기면 이전 계정의 캐시를 비운다", async () => {
  queryClient.setQueryData(["notification-settings"], { isPushEnabled: true });
  const { rerender } = await renderWithStatus("authenticated");

  await rerender({ status: "unauthenticated" });

  expect(clear).toHaveBeenCalledTimes(1);
  expect(queryClient.getQueryData(["notification-settings"])).toBeUndefined();
});

test("앱을 처음 켜서 로그인 안 된 상태로 확인되면 비우지 않는다", async () => {
  const { rerender } = await renderWithStatus("checking");

  await rerender({ status: "unauthenticated" });

  expect(clear).not.toHaveBeenCalled();
});

test("로그인하거나 토큰이 회전돼도 비우지 않는다", async () => {
  const { rerender } = await renderWithStatus("unauthenticated");

  await rerender({ status: "authenticated" });
  await rerender({ status: "authenticated" });

  expect(clear).not.toHaveBeenCalled();
});
