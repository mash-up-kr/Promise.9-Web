import {
  AlertDialog,
  AlertDialogButton,
} from "@/components/ui/alert-dialog/AlertDialog";

import type { useSaveSharedFolder } from "../hooks/useSaveSharedFolder";

type SaveSharedFolderDialogsProps = Pick<
  ReturnType<typeof useSaveSharedFolder>,
  "dialog" | "chooseDuplicateLinks" | "viewSavedFolder" | "closeDialog"
>;

// 시안 shared-folder / dialog / links-already-saved · already-saved — 바깥 탭으로 닫히지 않는다.
export function SaveSharedFolderDialogs({
  dialog,
  chooseDuplicateLinks,
  viewSavedFolder,
  closeDialog,
}: SaveSharedFolderDialogsProps) {
  return (
    <>
      <AlertDialog
        isOpen={dialog?.type === "duplicateLinks"}
        onClose={closeDialog}
        closeOnOverlayClick={false}
        title={`이미 저장된 링크가 ${dialog?.type === "duplicateLinks" ? dialog.count : 0}개 있어요`}
        description={
          "이 링크를 새 폴더로 옮길까요?\n옮기지 않으면 나머지 링크만 저장돼요."
        }
        actions={
          <>
            <AlertDialogButton
              label="건너뛰기"
              variant="secondary"
              onPress={() => chooseDuplicateLinks("skip")}
            />
            <AlertDialogButton
              label="옮기기"
              variant="primary"
              onPress={() => chooseDuplicateLinks("move")}
            />
          </>
        }
      />
      <AlertDialog
        isOpen={dialog?.type === "alreadySaved"}
        onClose={closeDialog}
        closeOnOverlayClick={false}
        title="이미 저장한 폴더예요"
        description="저장된 폴더에서 링크를 확인해 보세요."
        actions={
          <>
            <AlertDialogButton
              label="닫기"
              variant="secondary"
              onPress={closeDialog}
            />
            <AlertDialogButton
              label="폴더 보기"
              variant="primary"
              onPress={viewSavedFolder}
            />
          </>
        }
      />
    </>
  );
}
