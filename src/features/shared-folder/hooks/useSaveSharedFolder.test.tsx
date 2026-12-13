jest.mock("@shared/api", () => ({
  apiClient: { get: jest.fn(), post: jest.fn() },
}));

const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

import { apiClient } from "@shared/api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { type Metrics, SafeAreaProvider } from "react-native-safe-area-context";
import { SnackbarProvider } from "@/components/ui/snackbar/SnackbarProvider";

import { useSaveSharedFolder } from "./useSaveSharedFolder";

const mockGet = apiClient.get as jest.Mock;
const mockPost = apiClient.post as jest.Mock;

const statusResponse = (overrides: Record<string, unknown> = {}) => ({
  data: {
    success: true,
    data: {
      isOwner: false,
      folderId: null,
      savedFolderId: null,
      linkCount: 1,
      duplicateLinkCount: 0,
      folderLimitReached: false,
      ...overrides,
    },
  },
});

const metrics: Metrics = {
  frame: { x: 0, y: 0, width: 375, height: 812 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const renderSaveHook = async () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={queryClient}>
        <SnackbarProvider>{children}</SnackbarProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
  const { result } = await renderHook(useSaveSharedFolder, { wrapper });
  return result;
};

describe("useSaveSharedFolder", () => {
  beforeEach(() => {
    mockGet.mockReset().mockResolvedValue(statusResponse());
    mockPost.mockReset().mockReturnValue(new Promise(() => {}));
    mockPush.mockClear();
    mockReplace.mockClear();
  });

  test("진행 중에 다시 호출하면 조회·저장을 한 번만 한다", async () => {
    const result = await renderSaveHook();

    await act(async () => {
      result.current.save("abc");
      result.current.save("abc");
    });

    await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1));
    expect(mockGet).toHaveBeenCalledTimes(1);
  });

  test("[폴더 보기]를 다시 그리기 전에 두 번 눌러도 한 번만 이동한다", async () => {
    mockGet.mockResolvedValue(statusResponse({ savedFolderId: 77 }));
    const result = await renderSaveHook();

    await act(() => result.current.save("abc"));
    expect(result.current.dialog).toEqual({
      type: "alreadySaved",
      folderId: 77,
    });

    const { viewSavedFolder } = result.current;
    await act(async () => {
      viewSavedFolder();
      viewSavedFolder();
    });

    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalled();
    expect(result.current.dialog).toBeNull();
  });
});
