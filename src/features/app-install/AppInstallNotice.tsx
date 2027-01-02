import { getMobileOS, getStoreUrl } from "@shared/app-install/appInstall.utils";
import { useRouter } from "expo-router";
import { DismissibleNotice } from "@/components/ui/dismissible-notice/DismissibleNotice";
import { isWeb } from "@/constants/platform.constants";
import { ROUTES } from "@/constants/routes.constants";

// iPhone 은 Safari 기본 앱 배너가 맡는다(#228).
function canInstallAndroidApp(): boolean {
  return (
    isWeb &&
    getMobileOS(navigator.userAgent) === "android" &&
    getStoreUrl("android") !== null
  );
}

interface AppInstallNoticeProps {
  /** 바깥 여백 — 안내가 없을 때 빈자리가 남지 않게 감싸지 않고 넘긴다. */
  className?: string;
}

/** Android 모바일 웹에서만 보이는 앱 설치 안내. */
export function AppInstallNotice({ className }: AppInstallNoticeProps) {
  const router = useRouter();
  if (!canInstallAndroidApp()) return null;

  return (
    <DismissibleNotice
      className={className}
      storageKey="promise9_app_install_dismissed"
      trackingLabels={{
        action: "app_install.open_sheet",
        dismiss: "app_install.dismiss",
      }}
      message="앱 설치하고 푸시 알림 받기"
      // 360 폭에서 "푸시 알림"이 두 줄로 갈라지지 않게 줄바꿈 없는 공백을 쓴다.
      description={"앱에서는 리마인드를 푸시\u00A0알림으로도 받을 수 있어요"}
      action={{
        label: "앱 설치",
        onPress: () => router.push(ROUTES.APP_INSTALL),
      }}
    />
  );
}
