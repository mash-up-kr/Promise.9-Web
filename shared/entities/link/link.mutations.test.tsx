jest.mock("@shared/api", () => ({
  apiClient: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
}));

import { apiClient } from "@shared/api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";

import { linkKeys } from "./link.keys";
import {
  linkQueries,
  useCreateLinkMutation,
  useDeleteLinkMutation,
  useMoveLinksToFolderMutation,
  useRestoreLinkMutation,
  useUpdateLinkMutation,
} from "./link.queries";

const mockGet = apiClient.get as jest.Mock;
const mockPost = apiClient.post as jest.Mock;
const mockPatch = apiClient.patch as jest.Mock;
const mockDelete = apiClient.delete as jest.Mock;

// RNTL 14 의 renderHook 은 Promise 를 반환한다 — await 하지 않으면 result 가 비어 있다.
// gcTime 기본값(5분) 타이머가 남으면 jest worker 가 바로 종료되지 않아 0 으로 둔다.
async function renderMutation<T>(useMutationHook: () => T) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false, gcTime: 0 } },
  });
  const invalidate = jest.spyOn(queryClient, "invalidateQueries");
  const { result, unmount } = await renderHook(useMutationHook, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });

  return { result, invalidate, unmount, queryClient };
}

// 링크가 다른 폴더로 가거나 삭제되면 링크 목록·폴더 카운트·홈 키워드(폴더·태그별 링크 수)가 함께 낡는다.
// 폴더별 링크 목록은 별도 캐시가 아니라 링크 목록 캐시(linkKeys.lists())의 일부다.
const expectFolderCachesInvalidated = (invalidate: jest.SpyInstance) =>
  waitFor(() =>
    expect(
      invalidate.mock.calls.map(([options]) => options?.queryKey?.[0]),
    ).toEqual(expect.arrayContaining(["link", "folder", "recommendation"])),
  );

describe("useMoveLinksToFolderMutation", () => {
  beforeEach(() => {
    mockPatch.mockReset().mockResolvedValue({ data: { success: true } });
  });

  it("선택한 링크를 한 번의 요청으로 옮긴다", async () => {
    const { result } = await renderMutation(useMoveLinksToFolderMutation);
    result.current.mutate({ linkIds: [42, 43], folderId: 3 });

    await waitFor(() => expect(mockPatch).toHaveBeenCalledTimes(1));
    expect(mockPatch).toHaveBeenCalledWith("/links/folder", {
      linkIds: [42, 43],
      folderId: 3,
    });
  });

  it("미분류 이동은 folderId 를 null 로 보낸다", async () => {
    const { result } = await renderMutation(useMoveLinksToFolderMutation);
    result.current.mutate({ linkIds: [42], folderId: null });

    await waitFor(() =>
      expect(mockPatch).toHaveBeenCalledWith("/links/folder", {
        linkIds: [42],
        folderId: null,
      }),
    );
  });

  it("성공하면 폴더 링크 목록과 폴더 목록 캐시를 버린다", async () => {
    const { result, invalidate } = await renderMutation(
      useMoveLinksToFolderMutation,
    );
    result.current.mutate({ linkIds: [42], folderId: 3 });

    await expectFolderCachesInvalidated(invalidate);
  });

  it("성공하면 링크 상세 캐시를 한 번에 버린다(상세 화면 즉시 반영)", async () => {
    const { result, invalidate } = await renderMutation(
      useMoveLinksToFolderMutation,
    );
    result.current.mutate({ linkIds: [42, 43], folderId: 3 });

    await waitFor(() =>
      expect(
        invalidate.mock.calls
          .map(([options]) => options?.queryKey)
          .filter((key) => key?.[0] === "link" && key?.[1] === "detail"),
      ).toEqual([["link", "detail"]]),
    );
  });
});

describe("useDeleteLinkMutation", () => {
  beforeEach(() => {
    mockDelete.mockReset().mockResolvedValue({ data: { success: true } });
  });

  it("링크를 DELETE 한다", async () => {
    const { result } = await renderMutation(useDeleteLinkMutation);
    result.current.mutate(42);

    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith("/links/42"));
  });

  it("성공하면 폴더 링크 목록과 폴더 목록 캐시를 버린다", async () => {
    const { result, invalidate } = await renderMutation(useDeleteLinkMutation);
    result.current.mutate(42);

    await expectFolderCachesInvalidated(invalidate);
  });

  it("다른 정렬로 캐시된 목록에서도 삭제한 링크를 바로 뺀다", async () => {
    const { result, queryClient } = await renderMutation(useDeleteLinkMutation);
    const page = (linkIds: number[]) => ({
      links: linkIds.map((linkId) => ({ linkId })),
      pagination: { nextCursor: null, hasNext: false, limit: 30 },
    });
    const infiniteKey = linkKeys.infiniteList({ folderId: 1, order: "asc" });
    const listKey = linkKeys.list({ sortBy: "savedAt" });
    queryClient.setQueryData(infiniteKey, {
      pages: [page([41, 42]), page([43])],
      pageParams: ["", "c"],
    });
    queryClient.setQueryData(listKey, page([42, 44]));

    result.current.mutate(42);

    await waitFor(() =>
      expect(queryClient.getQueryData(listKey)).toEqual(page([44])),
    );
    expect(queryClient.getQueryData(infiniteKey)).toEqual({
      pages: [page([41]), page([43])],
      pageParams: ["", "c"],
    });
  });
});

describe("useRestoreLinkMutation", () => {
  const mockPost = apiClient.post as jest.Mock;

  beforeEach(() => {
    mockPost.mockReset().mockResolvedValue({ data: { success: true } });
  });

  it("삭제된 링크를 복구한다", async () => {
    const { result } = await renderMutation(useRestoreLinkMutation);
    result.current.mutate(42);

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/links/42/restore"),
    );
  });

  it("성공하면 폴더 링크 목록과 폴더 목록 캐시를 버린다", async () => {
    const { result, invalidate } = await renderMutation(useRestoreLinkMutation);
    result.current.mutate(42);

    await expectFolderCachesInvalidated(invalidate);
  });
});

describe("linkQueries.detail", () => {
  it("링크 상세를 조회해 UI LinkDetail 로 매핑해 반환한다", async () => {
    mockGet.mockReset().mockResolvedValue({
      data: {
        success: true,
        data: {
          linkId: 42,
          url: "https://toss.tech",
          folder: null,
          thumbnailUrl: null,
          title: "제목",
          source: "toss.tech",
          publishedAt: null,
          savedAt: "2026-07-13T00:00:00.000Z",
          isFavorite: false,
          viewedAt: null,
          processingStatus: "SUCCESS",
          aiSummary: null,
          tags: [],
          memo: null,
          relatedLinks: [],
        },
      },
    });

    const { queryFn } = linkQueries.detail("42");
    const detail = (await (queryFn as (context: unknown) => Promise<unknown>)({
      signal: undefined,
    })) as { linkId: number; url: string; title: string };

    expect(mockGet).toHaveBeenCalledWith("/links/42", { signal: undefined });
    expect(detail.linkId).toBe(42);
    expect(detail.url).toBe("https://toss.tech");
    expect(detail.title).toBe("제목");
  });
});

describe("useUpdateLinkMutation", () => {
  beforeEach(() => {
    mockPatch.mockReset().mockResolvedValue({ data: { success: true } });
  });

  it("전달된 필드만 PATCH 로 보낸다(메모)", async () => {
    const { result } = await renderMutation(useUpdateLinkMutation);
    result.current.mutate({ linkId: 42, memo: "새 메모" });

    await waitFor(() =>
      expect(mockPatch).toHaveBeenCalledWith("/links/42", { memo: "새 메모" }),
    );
  });

  it("즐겨찾기만 보낼 수 있다", async () => {
    const { result } = await renderMutation(useUpdateLinkMutation);
    result.current.mutate({ linkId: 42, isFavorite: true });

    await waitFor(() =>
      expect(mockPatch).toHaveBeenCalledWith("/links/42", { isFavorite: true }),
    );
  });

  it("customTitle 은 null(해제)도 그대로 보낸다", async () => {
    const { result } = await renderMutation(useUpdateLinkMutation);
    result.current.mutate({ linkId: 42, customTitle: null });

    await waitFor(() =>
      expect(mockPatch).toHaveBeenCalledWith("/links/42", {
        customTitle: null,
      }),
    );
  });

  // 해제(null)하면 돌아갈 수집 제목은 서버만 안다 — 다시 조회가 끝날 때까지 예전 제목이 남으면, 그 값을 기준으로 다시 고치게 된다.
  it("제목을 바꾸면 응답의 확정 제목을 상세 캐시에 바로 싣는다", async () => {
    mockPatch.mockResolvedValue({
      data: {
        success: true,
        data: { linkId: 42, title: "수집한 제목", customTitle: null },
      },
    });
    const { result, queryClient } = await renderMutation(useUpdateLinkMutation);
    queryClient.setQueryData(linkKeys.detail("42"), {
      linkId: 42,
      title: "고친 제목",
      customTitle: "고친 제목",
      memo: "메모",
    });
    result.current.mutate({ linkId: 42, customTitle: null });

    await waitFor(() =>
      expect(queryClient.getQueryData(linkKeys.detail("42"))).toEqual({
        linkId: 42,
        title: "수집한 제목",
        customTitle: null,
        memo: "메모",
      }),
    );
  });

  it("제목을 보내지 않은 수정은 응답으로 상세의 제목을 덮지 않는다", async () => {
    mockPatch.mockResolvedValue({
      data: {
        success: true,
        data: { linkId: 42, title: "늦게 온 예전 제목", customTitle: null },
      },
    });
    const { result, queryClient } = await renderMutation(useUpdateLinkMutation);
    const cached = { linkId: 42, title: "고친 제목", customTitle: "고친 제목" };
    queryClient.setQueryData(linkKeys.detail("42"), cached);
    result.current.mutate({ linkId: 42, memo: "새 메모" });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(queryClient.getQueryData(linkKeys.detail("42"))).toEqual(cached);
  });

  it("성공 시 상세·폴더·홈 키워드 캐시를 무효화한다", async () => {
    const { result, invalidate } = await renderMutation(useUpdateLinkMutation);
    result.current.mutate({ linkId: 42, memo: "x" });

    await expectFolderCachesInvalidated(invalidate);
  });
});

describe("useCreateLinkMutation", () => {
  beforeEach(() => {
    mockPost
      .mockReset()
      .mockResolvedValue({ data: { success: true, data: { linkId: 1 } } });
  });

  it("성공하면 링크·폴더·홈 키워드 캐시를 버린다", async () => {
    const { result, invalidate } = await renderMutation(useCreateLinkMutation);
    result.current.mutate({
      url: "https://example.com",
      folderId: null,
      memo: null,
      reminderAt: null,
    });

    await expectFolderCachesInvalidated(invalidate);
  });
});

test("저장 중 화면이 해제돼도 성공 콜백과 캐시 갱신을 실행한다", async () => {
  let completeRequest!: (response: {
    data: { data: { linkId: number } };
  }) => void;
  mockPost.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        completeRequest = resolve;
      }),
  );
  const onSuccess = jest.fn();
  const { result, invalidate, unmount } = await renderMutation(() =>
    useCreateLinkMutation({ onSuccess }),
  );
  const pending = result.current.mutateAsync({
    url: "https://example.com",
    folderId: null,
    memo: null,
    reminderAt: null,
  });
  await waitFor(() => expect(completeRequest).toBeDefined());
  await unmount();
  completeRequest({ data: { data: { linkId: 42 } } });
  await pending;
  expect(onSuccess).toHaveBeenCalledTimes(1);
  expect(onSuccess).toHaveBeenCalledWith({ linkId: 42 });
  await expectFolderCachesInvalidated(invalidate);
});

test("저장 API 실패 시 성공 콜백을 실행하지 않는다", async () => {
  mockPost.mockRejectedValueOnce(new Error("offline"));
  const onSuccess = jest.fn();
  const { result } = await renderMutation(() =>
    useCreateLinkMutation({ onSuccess }),
  );
  await expect(
    result.current.mutateAsync({
      url: "https://example.com",
      folderId: null,
      memo: null,
      reminderAt: null,
    }),
  ).rejects.toThrow("offline");
  expect(onSuccess).not.toHaveBeenCalled();
});
