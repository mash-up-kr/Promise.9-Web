jest.mock("@shared/api", () => ({ apiClient: { get: jest.fn() } }));

import { apiClient } from "@shared/api";

import {
  sharedFolderQueries,
  sharedFolderResponseSchema,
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
