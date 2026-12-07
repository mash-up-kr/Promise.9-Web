import { useEffect } from "react";

import { useSheetRouteNavigation } from "@/components/ui/sheet-screen/useSheetRouteNavigation";
import { isShareExtension, isWeb } from "@/constants/platform.constants";
import { ShareGuideSheet } from "@/features/share-guide/ShareGuideSheet";

export default function Route() {
  // 웹엔 OS 공유 메뉴의 앱 목록이 없고, 공유 확장 안에선 이미 공유 버튼을 쓰고 있다.
  if (isWeb || isShareExtension()) return <CloseImmediately />;
  return <ShareGuideSheet />;
}

// 홈으로 Redirect 하면 모달 자리에 홈이 하나 더 쌓인다 — 이 라우트만 닫는다.
function CloseImmediately() {
  const { closeSheet } = useSheetRouteNavigation();
  useEffect(() => {
    closeSheet();
  }, [closeSheet]);
  return null;
}
