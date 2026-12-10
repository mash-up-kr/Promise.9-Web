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
    openFolder(result.folderId);
    if (!result.isOwner) show(snackbarPresets.success("폴더를 저장했어요"));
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
      handleError(error, shareToken, () => save(shareToken));
      return;
    }
    await commit(shareToken, "skip");
  };

  const save = (shareToken: string) => runExclusive(() => start(shareToken));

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
    openFolder(current.folderId);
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
