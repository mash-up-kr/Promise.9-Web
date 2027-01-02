import { apiClient, type SuccessResponse } from "@shared/api";
import { folderKeys } from "@shared/entities/folder/folder.keys";
import { linkKeys } from "@shared/entities/link/link.keys";
import { recommendationKeys } from "@shared/entities/recommendation/recommendation.keys";
import { isSharedFolderUnavailableError } from "@shared/entities/shared-folder/shared-folder.errors";
import {
  infiniteQueryOptions,
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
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

/** GET /shared-folders/{shareToken}/save-status — 로그인 사용자가 저장하기 전에 띄울 안내를 고르는 값. */
export const sharedFolderSaveStatusSchema = z.looseObject({
  isOwner: z.boolean(),
  /** 본인이면 원본 폴더 ID. */
  folderId: z.number().nullable(),
  /** 이미 저장한 복사본 폴더 ID. */
  savedFolderId: z.number().nullable(),
  linkCount: z.number(),
  duplicateLinkCount: z.number(),
  folderLimitReached: z.boolean(),
});

const saveSharedFolderResponseSchema = z.looseObject({
  /** 새 복사본·기존 복사본·본인 원본. 한도라 미분류에 저장했으면 null. */
  folderId: z.number().nullable(),
  isOwner: z.boolean(),
  alreadySaved: z.boolean(),
  savedToUnclassified: z.boolean(),
  savedLinkCount: z.number(),
  skippedLinkCount: z.number(),
  movedLinkCount: z.number(),
});

export type SharedFolderLink = z.infer<typeof sharedFolderLinkSchema>;
export type SharedFolderSaveStatus = z.infer<
  typeof sharedFolderSaveStatusSchema
>;
export type SaveSharedFolderResult = z.infer<
  typeof saveSharedFolderResponseSchema
>;
export type SharedFolderResponse = z.infer<typeof sharedFolderResponseSchema>;

/** 서버 limit 최대치. */
const PAGE_LIMIT = 30;

const sharedFolderKeys = {
  root: () => ["shared-folder"] as const,
  detail: (shareToken: string) =>
    [...sharedFolderKeys.root(), "detail", shareToken] as const,
  saveStatus: (shareToken: string) =>
    [...sharedFolderKeys.root(), "save-status", shareToken] as const,
};

const sharedFolderPath = (shareToken: string) =>
  `/shared-folders/${encodeURIComponent(shareToken)}`;

export const sharedFolderQueries = {
  keys: sharedFolderKeys,
  detail: (shareToken: string) =>
    infiniteQueryOptions({
      queryKey: sharedFolderKeys.detail(shareToken),
      // 공유가 끝난 폴더는 예상된 결과라 null 로 돌려준다 — 던지면 재시도하고 React 가 console.error 를 남긴다.
      queryFn: async ({
        pageParam,
        signal,
      }): Promise<SharedFolderResponse | null> => {
        try {
          const { data } = await apiClient.get<SuccessResponse<unknown>>(
            sharedFolderPath(shareToken),
            {
              params: { limit: PAGE_LIMIT, cursor: pageParam || undefined },
              signal,
            },
          );

          return sharedFolderResponseSchema.parse(data.data);
        } catch (error) {
          if (isSharedFolderUnavailableError(error)) return null;
          throw error;
        }
      },
      initialPageParam: "",
      getNextPageParam: (lastPage) =>
        lastPage?.pagination.hasNext
          ? (lastPage.pagination.nextCursor ?? undefined)
          : undefined,
    }),
  saveStatus: (shareToken: string) =>
    queryOptions({
      queryKey: sharedFolderKeys.saveStatus(shareToken),
      queryFn: async ({ signal }) => {
        const { data } = await apiClient.get<SuccessResponse<unknown>>(
          `${sharedFolderPath(shareToken)}/save-status`,
          { signal },
        );

        return sharedFolderSaveStatusSchema.parse(data.data);
      },
    }),
};

export interface SaveSharedFolderVariables {
  shareToken: string;
  /** 이미 저장한 링크: skip 은 원래 폴더에 두고, move 는 새 폴더로 옮긴다. */
  duplicateLinks: "skip" | "move";
}

// POST /shared-folders/{shareToken}/save — 공유 폴더를 내 보관함에 복사한다.
export function useSaveSharedFolderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      shareToken,
      duplicateLinks,
    }: SaveSharedFolderVariables) => {
      const { data } = await apiClient.post<SuccessResponse<unknown>>(
        `${sharedFolderPath(shareToken)}/save`,
        { duplicateLinks },
      );

      return saveSharedFolderResponseSchema.parse(data.data);
    },
    onSuccess: (_result, { shareToken }) => {
      queryClient.invalidateQueries({ queryKey: folderKeys.root() });
      queryClient.invalidateQueries({ queryKey: linkKeys.root() });
      queryClient.invalidateQueries({ queryKey: recommendationKeys.root() });
      queryClient.invalidateQueries({
        queryKey: sharedFolderKeys.saveStatus(shareToken),
      });
    },
  });
}
