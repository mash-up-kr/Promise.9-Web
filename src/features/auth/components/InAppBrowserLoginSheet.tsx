import { ActionButton } from "@promise9/ui/action-button/ActionButton";
import { GuideSheet } from "@/components/ui/guide-sheet/GuideSheet";
import { useSnackbar } from "@/components/ui/snackbar/SnackbarProvider";
import { snackbarPresets } from "@/components/ui/snackbar/snackbar.presets";
import { COPY_FAILED_MESSAGE, copyToClipboard } from "@/utils/share";

interface InAppBrowserLoginSheetProps {
  onClose: () => void;
}

// 시안 login / sheet / in-app-browser(결정 ⑲). 모바일 인앱은 앱 열기 화면이 맡아, OS 를 모르는 인앱(카카오톡 PC 등)에만 뜬다.
export function InAppBrowserLoginSheet({
  onClose,
}: InAppBrowserLoginSheetProps) {
  const { show } = useSnackbar();

  const copyLink = async () => {
    show(
      (await copyToClipboard(window.location.href))
        ? snackbarPresets.success("링크를 복사했어요")
        : snackbarPresets.failed(COPY_FAILED_MESSAGE),
    );
  };

  return (
    <GuideSheet
      onClose={onClose}
      title="다른 브라우저에서 로그인해 주세요"
      description={
        "카카오톡·인스타그램 안에서는\nGoogle 로그인을 할 수 없어요."
      }
    >
      <ActionButton onPress={copyLink}>링크 복사</ActionButton>
    </GuideSheet>
  );
}
