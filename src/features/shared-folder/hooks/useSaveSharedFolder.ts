import { isSharedFolderUnavailableError } from "@shared/entities/shared-folder/shared-folder.errors";
import {
  type SaveSharedFolderResult,
  type SaveSharedFolderVariables,
  sharedFolderQueries,
  useSaveSharedFolderMutation,
} from "@shared/entities/shared-folder/shared-folder.queries";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { useSnackbar } from "@/components/ui/snackbar/SnackbarProvider";
import { snackbarPresets } from "@/components/ui/snackbar/snackbar.presets";
import { archiveDetailHref } from "@/constants/routes.constants";
import {
  type SharedFolderSavedVariant,
  sharedFolderSavedHref,
} from "@/constants/sharedFolderRoutes.constants";
import { useIsMobileWeb } from "@/hooks/useIsMobileWeb";

type DuplicateLinks = SaveSharedFolderVariables["duplicateLinks"];

export type SaveSharedFolderDialog =
  | { type: "duplicateLinks"; shareToken: string; count: number }
  | { type: "alreadySaved"; folderId: number };

// features 끼리 import 하지 않아 보관함의 UNCATEGORIZED_FOLDER 대신 같은 값을 둔다.
const UNCATEGORIZED_FOLDER_HREF = archiveDetailHref("uncategorized", "미분류");

/** 로그인 사용자의 공유 폴더 저장 흐름: save-status → (안내) → save → 결과 처리. */
export function useSaveSharedFolder() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { show } = useSnackbar();
  const { mutateAsync } = useSaveSharedFolderMutation();
  const isMobileWeb = useIsMobileWeb();
  // 로그인 직후 자동 저장인지 — 모바일 웹 완료 시트 문구가 갈린다. 다이얼로그를 거쳐도 유지한다.
  const savedVariantRef = useRef<SharedFolderSavedVariant>("member");
  const isRunningRef = useRef(false);
  const [isPending, setIsPending] = useState(false);
  const [dialog, setDialogState] = useState<SaveSharedFolderDialog | null>(
    null,
  );
  // 다시 그리기 전에 같은 버튼을 두 번 눌러도 한 번만 처리하게 지금 값을 따로 든다.
  const dialogRef = useRef<SaveSharedFolderDialog | null>(null);
  const setDialog = (next: SaveSharedFolderDialog | null) => {
    dialogRef.current = next;
    setDialogState(next);
  };

  const openFolder = (folderId: number) =>
    router.push(archiveDetailHref(String(folderId)));
  // 저장한 사본으로 갈 땐 공유 폴더를 기록에서 빼, 뒤로가기로 다시 저장 버튼에 돌아오지 않게 한다.
  const openSavedFolder = (folderId: number) =>
    router.replace(archiveDetailHref(String(folderId)));

  // 저장은 복사본이 남아 있을 때만 멱등이라 진행 중 요청은 하나만 둔다.
  const runExclusive = async (task: () => Promise<void>) => {
    if (isRunningRef.current) return;
    isRunningRef.current = true;
    setIsPending(true);
    try {
      await task();
    } finally {
      isRunningRef.current = false;
      setIsPending(false);
    }
  };

  const handleError = (
    error: unknown,
    shareToken: string,
    retry: () => void,
  ) => {
    if (isSharedFolderUnavailableError(error)) {
      queryClient.resetQueries({
        queryKey: sharedFolderQueries.detail(shareToken).queryKey,
      });
      return;
    }
    show(
      snackbarPresets.failed(
        "폴더를 저장하지 못했어요. 다시 시도해 주세요.",
        retry,
      ),
    );
  };

  const handleResult = (result: SaveSharedFolderResult) => {
    if (result.savedToUnclassified) {
      show(
        snackbarPresets.success(
          "폴더가 30개라 링크만 미분류에 저장했어요",
          () => router.push(UNCATEGORIZED_FOLDER_HREF),
        ),
      );
      return;
    }
    if (result.folderId === null) return;
    if (result.alreadySaved) {
      setDialog({ type: "alreadySaved", folderId: result.folderId });
      return;
    }
    if (result.isOwner) {
      openFolder(result.folderId);
      return;
    }
    openSavedFolder(result.folderId);
    // 정책 1·결정 ⑳: 모바일 웹은 복사된 폴더 위에 앱 유도 시트, 앱·데스크톱 웹은 스낵바.
    if (isMobileWeb) {
      router.push(
        sharedFolderSavedHref(result.folderId, savedVariantRef.current),
      );
      return;
    }
    show(snackbarPresets.success("폴더를 저장했어요"));
  };

  const commit = async (shareToken: string, duplicateLinks: DuplicateLinks) => {
    try {
      handleResult(await mutateAsync({ shareToken, duplicateLinks }));
    } catch (error) {
      handleError(error, shareToken, () =>
        runExclusive(() => commit(shareToken, duplicateLinks)),
      );
    }
  };

  const start = async (shareToken: string) => {
    try {
      const status = await queryClient.fetchQuery({
        ...sharedFolderQueries.saveStatus(shareToken),
        staleTime: 0,
      });
      if (status.isOwner && status.folderId !== null) {
        openFolder(status.folderId);
        return;
      }
      if (status.savedFolderId !== null) {
        setDialog({ type: "alreadySaved", folderId: status.savedFolderId });
        return;
      }
      // 한도에 걸리면 서버가 겹치는 링크를 늘 건너뛰므로 묻지 않는다.
      if (status.duplicateLinkCount > 0 && !status.folderLimitReached) {
        setDialog({
          type: "duplicateLinks",
          shareToken,
          count: status.duplicateLinkCount,
        });
        return;
      }
    } catch (error) {
      handleError(error, shareToken, () =>
        runExclusive(() => start(shareToken)),
      );
      return;
    }
    await commit(shareToken, "skip");
  };

  const save = (shareToken: string, { isAfterLogin = false } = {}) =>
    runExclusive(async () => {
      savedVariantRef.current = isAfterLogin ? "afterLogin" : "member";
      await start(shareToken);
    });

  const chooseDuplicateLinks = (duplicateLinks: DuplicateLinks) => {
    const current = dialogRef.current;
    if (current?.type !== "duplicateLinks") return;
    const { shareToken } = current;
    setDialog(null);
    runExclusive(() => commit(shareToken, duplicateLinks));
  };

  const viewSavedFolder = () => {
    const current = dialogRef.current;
    if (current?.type !== "alreadySaved") return;
    setDialog(null);
    openSavedFolder(current.folderId);
  };

  return {
    save,
    isPending,
    dialog,
    chooseDuplicateLinks,
    viewSavedFolder,
    closeDialog: () => setDialog(null),
  };
}
