jest.mock("@shared/api", () => ({
  apiClient: { get: jest.fn(), post: jest.fn() },
}));

import { apiClient } from "@shared/api";
import { ApiError } from "@shared/api/errors";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react-native";
import type { AxiosResponse } from "axios";
import { createElement, type ReactNode } from "react";

import {
  sharedFolderQueries,
  sharedFolderResponseSchema,
  useSaveSharedFolderMutation,
} from "./shared-folder.queries";

const validResponse = {
  folderName: "개발 블로그",
  color: "#61a8ef",
  sharedAt: "2026-11-09T12:34:56.000Z",
  links: [
    {
      linkId: 11,
      url: "https://example.com/post",
      title: null,
      source: null,
      thumbnailUrl: null,
      savedAt: "2026-11-01T00:00:00.000Z",
    },
  ],
  pagination: { nextCursor: null, hasNext: false, limit: 30 },
};

type InfiniteQueryFn = (ctx: {
  signal: AbortSignal;
  pageParam: string;
}) => Promise<unknown>;

describe("sharedFolderResponseSchema", () => {
  it("처리 중이라 제목·출처·썸네일이 null 인 링크도 통과시킨다", () => {
    expect(sharedFolderResponseSchema.safeParse(validResponse).success).toBe(
      true,
    );
  });

  it("링크 url 이 빠지면 거부한다", () => {
    const { url: _url, ...withoutUrl } = validResponse.links[0];
    expect(
      sharedFolderResponseSchema.safeParse({
        ...validResponse,
        links: [withoutUrl],
      }).success,
    ).toBe(false);
  });
});

describe("sharedFolderQueries.detail", () => {
  beforeEach(() => {
    jest.mocked(apiClient.get).mockReset();
  });

  it("토큰마다 다른 queryKey 를 쓴다", () => {
    expect(sharedFolderQueries.detail("a").queryKey).not.toEqual(
      sharedFolderQueries.detail("b").queryKey,
    );
  });

  it("첫 페이지는 커서 없이 limit 30 으로 /shared-folders/{token} 을 호출한다", async () => {
    jest
      .mocked(apiClient.get)
      .mockResolvedValue({ data: { data: validResponse } });
    const { queryFn } = sharedFolderQueries.detail("abc");
    const signal = new AbortController().signal;

    const result = await (queryFn as InfiniteQueryFn)({
      signal,
      pageParam: "",
    });

    expect(apiClient.get).toHaveBeenCalledWith("/shared-folders/abc", {
      params: { limit: 30, cursor: undefined },
      signal,
    });
    expect(result).toMatchObject({ folderName: "개발 블로그" });
  });

  it("토큰은 경로 조각으로 인코딩한다", async () => {
    jest
      .mocked(apiClient.get)
      .mockResolvedValue({ data: { data: validResponse } });
    const { queryFn } = sharedFolderQueries.detail("a/b?c");

    await (queryFn as InfiniteQueryFn)({
      signal: new AbortController().signal,
      pageParam: "c1",
    });

    expect(apiClient.get).toHaveBeenCalledWith(
      "/shared-folders/a%2Fb%3Fc",
      expect.objectContaining({ params: { limit: 30, cursor: "c1" } }),
    );
  });

  it("계약과 다른 응답이면 던진다", async () => {
    jest
      .mocked(apiClient.get)
      .mockResolvedValue({ data: { data: { folderName: "x" } } });
    const { queryFn } = sharedFolderQueries.detail("abc");

    await expect(
      (queryFn as InfiniteQueryFn)({
        signal: new AbortController().signal,
        pageParam: "",
      }),
    ).rejects.toThrow();
  });

  it.each([
    ["공유가 끝난 폴더(920004)는 null 로 돌려준다", 920004, true],
    ["다른 404 는 던진다", 920001, false],
  ])("%s", async (_name, errorCode, isUnavailable) => {
    const error = new ApiError({
      status: 404,
      data: { success: false, error: { code: 404, errorCode, message: "" } },
    } as unknown as AxiosResponse);
    jest.mocked(apiClient.get).mockRejectedValue(error);
    const { queryFn } = sharedFolderQueries.detail("abc");
    const result = (queryFn as InfiniteQueryFn)({
      signal: new AbortController().signal,
      pageParam: "",
    });

    if (isUnavailable) await expect(result).resolves.toBeNull();
    else await expect(result).rejects.toBe(error);
  });

  it("다음 커서는 hasNext 일 때만 반환한다", () => {
    const { getNextPageParam } = sharedFolderQueries.detail("abc");
    const more = {
      ...validResponse,
      pagination: { nextCursor: "c2", hasNext: true, limit: 30 },
    };

    expect(getNextPageParam?.(more, [more], "", [])).toBe("c2");
    expect(
      getNextPageParam?.(validResponse, [validResponse], "", []),
    ).toBeUndefined();
  });
});

const saveStatus = {
  isOwner: false,
  folderId: null,
  savedFolderId: null,
  linkCount: 10,
  duplicateLinkCount: 2,
  folderLimitReached: false,
};

const saveResult = {
  folderId: 123,
  isOwner: false,
  alreadySaved: false,
  savedToUnclassified: false,
  savedLinkCount: 8,
  skippedLinkCount: 2,
  movedLinkCount: 0,
};

const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false, gcTime: 0 },
    },
  });

describe("sharedFolderQueries.saveStatus", () => {
  beforeEach(() => {
    jest.mocked(apiClient.get).mockReset();
  });

  it("GET /shared-folders/{token}/save-status 응답을 검증해 돌려준다", async () => {
    jest
      .mocked(apiClient.get)
      .mockResolvedValue({ data: { data: saveStatus } });

    await expect(
      createQueryClient().fetchQuery(sharedFolderQueries.saveStatus("a/b")),
    ).resolves.toEqual(saveStatus);
    expect(apiClient.get).toHaveBeenCalledWith(
      "/shared-folders/a%2Fb/save-status",
      expect.objectContaining({ signal: expect.anything() }),
    );
  });

  it("계약과 다른 응답이면 던진다", async () => {
    jest
      .mocked(apiClient.get)
      .mockResolvedValue({ data: { data: { isOwner: false } } });

    await expect(
      createQueryClient().fetchQuery(sharedFolderQueries.saveStatus("abc")),
    ).rejects.toThrow();
  });
});

describe("useSaveSharedFolderMutation", () => {
  beforeEach(() => {
    jest
      .mocked(apiClient.post)
      .mockReset()
      .mockResolvedValue({ data: { data: saveResult } });
  });

  const renderMutation = async (queryClient: QueryClient) => {
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);
    const { result } = await renderHook(useSaveSharedFolderMutation, {
      wrapper,
    });
    return result;
  };

  it("겹치는 링크 처리 방식을 본문에 담아 POST 하고 결과를 돌려준다", async () => {
    const result = await renderMutation(createQueryClient());

    await expect(
      result.current.mutateAsync({ shareToken: "abc", duplicateLinks: "move" }),
    ).resolves.toEqual(saveResult);
    expect(apiClient.post).toHaveBeenCalledWith("/shared-folders/abc/save", {
      duplicateLinks: "move",
    });
  });

  it("저장하면 폴더·링크·홈 키워드·저장 전 상태 캐시를 버린다", async () => {
    const queryClient = createQueryClient();
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");
    const result = await renderMutation(queryClient);

    await result.current.mutateAsync({
      shareToken: "abc",
      duplicateLinks: "skip",
    });

    expect(invalidate.mock.calls.map(([options]) => options?.queryKey)).toEqual(
      expect.arrayContaining([
        ["folder"],
        ["link"],
        ["recommendation"],
        sharedFolderQueries.saveStatus("abc").queryKey,
      ]),
    );
  });
});
