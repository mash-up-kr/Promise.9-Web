import { ActionButton } from "@promise9/ui/action-button/ActionButton";
import { getMobileOS } from "@shared/app-install/appInstall.utils";
import { GuideSheet } from "@/components/ui/guide-sheet/GuideSheet";
import { useSnackbar } from "@/components/ui/snackbar/SnackbarProvider";
import { snackbarPresets } from "@/components/ui/snackbar/snackbar.presets";
import { openUrlInPlace } from "@/utils/openUrlInPlace";
import { COPY_FAILED_MESSAGE, copyToClipboard } from "@/utils/share";
import { chromeIntentUrl } from "../inAppBrowser";

interface InAppBrowserLoginSheetProps {
  onClose: () => void;
}

// 시안 login / sheet / in-app-browser(결정 ⑲). iOS 는 웹에서 다른 브라우저로 넘길 방법이 없어 [링크 복사]만 둔다.
export function InAppBrowserLoginSheet({
  onClose,
}: InAppBrowserLoginSheetProps) {
  const { show } = useSnackbar();
  const url = window.location.href;
  const canOpenOtherBrowser = getMobileOS(navigator.userAgent) === "android";

  const copyLink = async () => {
    show(
      (await copyToClipboard(url))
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
      {canOpenOtherBrowser && (
        <ActionButton onPress={() => openUrlInPlace(chromeIntentUrl(url))}>
          다른 브라우저로 열기
        </ActionButton>
      )}
      <ActionButton
        variant={canOpenOtherBrowser ? "assistive" : "primary"}
        onPress={copyLink}
      >
        링크 복사
      </ActionButton>
    </GuideSheet>
  );
}
