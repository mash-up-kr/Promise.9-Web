import { ActionButton } from "@promise9/ui/action-button/ActionButton";
import { Text } from "@promise9/ui/text/Text";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { SheetScreen } from "@/components/ui/sheet-screen/SheetScreen";
import { useSheetRouteNavigation } from "@/components/ui/sheet-screen/useSheetRouteNavigation";
import { releaseNoticeSlot } from "@/features/app-notice/noticeSlot";
import { shareUrl } from "@/utils/share";

import { ShareGuideSteps } from "./components/ShareGuideSteps";
import { ShareSheetIllustration } from "./components/ShareSheetIllustration";
import {
  SHARE_GUIDE_COPY,
  SHARE_GUIDE_SHARE_URL,
  SHARE_GUIDE_STEPS,
} from "./shareGuide.constants";
import { markShareGuideShown } from "./shareGuideStorage";
import { getShareGuideVariant } from "./shareGuideVariant";

/** 공유 버튼으로 바로 저장하는 법을 한 번 알려 주는 시트. */
export function ShareGuideSheet() {
  const { closeSheet } = useSheetRouteNavigation();
  const [isSharing, setIsSharing] = useState(false);
  const hasClosedRef = useRef(false);
  const variant = getShareGuideVariant();

  // 쓸어 닫기·뒤로 가기·표시 중 종료에도 다시 뜨지 않게 뜨는 순간 기록하고,
  // 내려가면 슬롯을 돌려줘 같은 실행의 다른 안내(알림 권한 등)를 막지 않는다.
  useEffect(() => {
    void markShareGuideShown();
    return () => releaseNoticeSlot("shareGuide");
  }, []);

  const close = () => {
    if (hasClosedRef.current) return;
    hasClosedRef.current = true;
    closeSheet();
  };

  const openShareMenu = async () => {
    if (isSharing) return;
    setIsSharing(true);
    await shareUrl(SHARE_GUIDE_SHARE_URL);
    close();
  };

  return (
    <SheetScreen onClose={close}>
      <View className="pt-3">
        <View className="gap-3">
          <Text
            variant="heading-2"
            className="pb-3 text-center text-text-strong"
          >
            {SHARE_GUIDE_COPY.title}
          </Text>
          <ShareSheetIllustration variant={variant} />
          <ShareGuideSteps steps={SHARE_GUIDE_STEPS[variant]} />
        </View>
        <View className="mt-11 gap-2">
          <ActionButton onPress={openShareMenu} isLoading={isSharing}>
            {SHARE_GUIDE_COPY.primary}
          </ActionButton>
          <ActionButton
            variant="assistive"
            onPress={close}
            disabled={isSharing}
          >
            {SHARE_GUIDE_COPY.secondary}
          </ActionButton>
        </View>
      </View>
    </SheetScreen>
  );
}
