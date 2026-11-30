import { apiClient, type SuccessResponse } from "@shared/api";
import { infiniteQueryOptions } from "@tanstack/react-query";
import { z } from "zod";

const sharedFolderLinkSchema = z.looseObject({
  linkId: z.number(),
  url: z.string(),
  // 서버가 아직 처리 중인 링크는 null 이다.
  title: z.string().nullable(),
  source: z.string().nullable(),
  thumbnailUrl: z.string().nullable(),
  savedAt: z.string(),
});

/** GET /shared-folders/{shareToken} 응답 — 로그인 없이 읽는 공유 폴더 한 페이지. */
export const sharedFolderResponseSchema = z.looseObject({
  folderName: z.string(),
  color: z.string(),
  sharedAt: z.string(),
  links: z.array(sharedFolderLinkSchema),
  pagination: z.looseObject({
    nextCursor: z.string().nullable(),
    hasNext: z.boolean(),
    limit: z.number(),
  }),
});

export type SharedFolderLink = z.infer<typeof sharedFolderLinkSchema>;
export type SharedFolderResponse = z.infer<typeof sharedFolderResponseSchema>;

/** 서버 limit 최대치. */
const PAGE_LIMIT = 30;

const sharedFolderKeys = {
  root: () => ["shared-folder"] as const,
  detail: (shareToken: string) =>
    [...sharedFolderKeys.root(), "detail", shareToken] as const,
};

export const sharedFolderQueries = {
  keys: sharedFolderKeys,
  detail: (shareToken: string) =>
    infiniteQueryOptions({
      queryKey: sharedFolderKeys.detail(shareToken),
      queryFn: async ({ pageParam, signal }) => {
        const { data } = await apiClient.get<SuccessResponse<unknown>>(
          `/shared-folders/${encodeURIComponent(shareToken)}`,
          {
            params: { limit: PAGE_LIMIT, cursor: pageParam || undefined },
            signal,
          },
        );

        return sharedFolderResponseSchema.parse(data.data);
      },
      initialPageParam: "",
      getNextPageParam: (lastPage) =>
        lastPage.pagination.hasNext
          ? (lastPage.pagination.nextCursor ?? undefined)
          : undefined,
    }),
};
