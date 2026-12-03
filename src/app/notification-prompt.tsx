import { useEffect } from "react";

import { useSheetRouteNavigation } from "@/components/ui/sheet-screen/useSheetRouteNavigation";
import { isShareExtension, isWeb } from "@/constants/platform.constants";
import { ReminderPromptSheet } from "@/features/reminder-prompt/ReminderPromptSheet";

export default function Route() {
  // 웹엔 푸시가 없고, 공유 확장 프로세스에선 권한 팝업을 띄울 수 없다.
  if (isWeb || isShareExtension()) return <CloseImmediately />;
  return <ReminderPromptSheet />;
}

// 홈으로 Redirect 하면 모달 자리에 홈이 하나 더 쌓인다 — 이 라우트만 닫는다.
function CloseImmediately() {
  const { closeSheet } = useSheetRouteNavigation();
  useEffect(() => {
    closeSheet();
  }, [closeSheet]);
  return null;
}
