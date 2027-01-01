import { ActionButton } from "@promise9/ui/action-button/ActionButton";
import { Text } from "@promise9/ui/text/Text";
import { getStoreUrl } from "@shared/app-install/appInstall.utils";
import { Image } from "expo-image";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { withTracking } from "@/components/analytics/withTracking";
import {
  APP_SCHEME_URL,
  sharedFolderAppUrl,
} from "@/constants/sharedFolderRoutes.constants";
import { openUrlInPlace } from "@/utils/openUrlInPlace";
import { appIntentUrl, type MobileInAppBrowser } from "../inAppBrowser";
import { BackToSharedFolderButton } from "./BackToSharedFolderButton";

const characterSource = require("@/assets/images/store-icon-character.png");

const TrackedActionButton = withTracking(ActionButton);

const STORE_LABEL = {
  ios: "App Store에서 받기",
  android: "Google Play에서 받기",
} as const;

interface InAppBrowserOpenAppProps {
  browser: MobileInAppBrowser;
  /** 공유 폴더에서 왔을 때만 — 앱의 같은 폴더를 열고, 닫기로 돌아간다. */
  shareToken: string | null;
}

// 시안 in-app-browser / open-app. 앱 설치 여부를 알 수 없어 두 버튼을 늘 함께 두고, 뜨자마자 이동하지 않는다.
export function InAppBrowserOpenApp({
  browser: { inApp, os },
  shareToken,
}: InAppBrowserOpenAppProps) {
  const insets = useSafeAreaInsets();
  const appUrl = shareToken ? sharedFolderAppUrl(shareToken) : APP_SCHEME_URL;
  const storeUrl = getStoreUrl(os);
  const customData = { in_app: inApp, from_shared_folder: shareToken !== null };

  return (
    <View
      className="flex-1 bg-background-base"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
    >
      <View className="flex-1 items-center justify-center gap-10">
        <Image
          source={characterSource}
          contentFit="contain"
          style={{ width: 112, height: 90 }}
        />
        <View className="w-full items-center gap-2 px-5">
          <Text variant="title" className="text-center text-text-strong">
            링띵동 앱에서 열기
          </Text>
          <Text
            variant="body-2-reading"
            className="text-center text-text-alternative"
          >
            로그인과 링크 저장은 앱에서 할 수 있어요.
          </Text>
        </View>
      </View>
      <View className="gap-2 px-5 pt-3 pb-8">
        <TrackedActionButton
          tracking={{
            label: "in_app_open_app.open_app",
            custom_data: customData,
          }}
          onPress={() =>
            openUrlInPlace(os === "android" ? appIntentUrl(appUrl) : appUrl)
          }
        >
          앱 열기
        </TrackedActionButton>
        {/* Google Play 게시를 내리면(IS_PLAY_STORE_RELEASED=false) 보낼 스토어가 없다. */}
        {storeUrl && (
          <TrackedActionButton
            variant="assistive"
            tracking={{
              label: "in_app_open_app.open_store",
              custom_data: customData,
            }}
            onPress={() => openUrlInPlace(storeUrl)}
          >
            {STORE_LABEL[os]}
          </TrackedActionButton>
        )}
      </View>
      {shareToken && <BackToSharedFolderButton shareToken={shareToken} />}
    </View>
  );
}
