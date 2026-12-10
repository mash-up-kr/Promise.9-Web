import { ActionButton } from "@promise9/ui/action-button/ActionButton";
import { useLocalSearchParams } from "expo-router";
import { GuideSheet } from "@/components/ui/guide-sheet/GuideSheet";
import { Illustration } from "@/components/ui/illustration/Illustration";
import { useSheetRouteNavigation } from "@/components/ui/sheet-screen/useSheetRouteNavigation";
import {
  APP_SCHEME_URL,
  type SharedFolderSavedVariant,
} from "@/constants/sharedFolderRoutes.constants";
import { openUrlInPlace } from "@/utils/openUrlInPlace";

const COPY: Record<
  SharedFolderSavedVariant,
  { title: string; description: string }
> = {
  member: {
    title: "링띵동을 앱에서 이용해 보세요",
    description: "저장한 링크를 언제 어디서든\n쉽게 확인하고 관리해 보세요.",
  },
  afterLogin: {
    title: "폴더 저장을 완료했어요",
    description: "저장한 폴더에서 링크를 확인하고 관리해 보세요.",
  },
};

/** 모바일 웹에서 공유 폴더를 저장한 뒤, 복사된 폴더 위에 띄우는 앱 유도 시트(정책 1·결정 ⑳). */
export function SharedFolderSavedSheet() {
  const { closeSheet } = useSheetRouteNavigation();
  const { folderId, variant } = useLocalSearchParams<{
    folderId?: string;
    variant?: string;
  }>();
  const copy = COPY[variant === "afterLogin" ? "afterLogin" : "member"];
  // 주소 파라미터라 숫자일 때만 폴더 경로를 붙인다.
  const appUrl = /^\d+$/.test(folderId ?? "")
    ? `${APP_SCHEME_URL}archive/${folderId}`
    : APP_SCHEME_URL;

  return (
    <GuideSheet
      onClose={closeSheet}
      illustration={<Illustration name="save-guide-done" size={160} />}
      {...copy}
    >
      <ActionButton onPress={() => openUrlInPlace(appUrl)}>
        앱 열기
      </ActionButton>
      <ActionButton variant="assistive" onPress={closeSheet}>
        브라우저에서 계속하기
      </ActionButton>
    </GuideSheet>
  );
}
