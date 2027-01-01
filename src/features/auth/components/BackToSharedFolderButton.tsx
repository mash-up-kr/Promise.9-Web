import { useRouter } from "expo-router";
import { X } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton } from "@/components/ui/icon-button/IconButton";
import { sharedFolderHref } from "@/constants/routes.constants";
import { cancelSharedFolderAutoSaveRequest } from "@/lib/sharedFolderAutoSave";

// 시안 login / from-shared-folder: 상태 바 아래 10.
const CLOSE_BUTTON_TOP = 10;

// 정책 3-⑥: 닫으면 저장하지 않고 공유 폴더로 돌아간다.
export function BackToSharedFolderButton({
  shareToken,
}: {
  shareToken: string;
}) {
  const router = useRouter();
  const { top } = useSafeAreaInsets();

  return (
    <IconButton
      iconNode={X}
      accessibilityLabel="닫기"
      onPress={() => {
        cancelSharedFolderAutoSaveRequest();
        if (router.canGoBack()) router.back();
        else router.replace(sharedFolderHref(shareToken));
      }}
      style={{ position: "absolute", left: 20, top: top + CLOSE_BUTTON_TOP }}
    />
  );
}
