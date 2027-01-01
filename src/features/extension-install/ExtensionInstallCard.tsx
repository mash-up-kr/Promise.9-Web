import { InlineNotice } from "@promise9/ui/inline-notice/InlineNotice";
import { useState } from "react";
import { View } from "react-native";
import { useTrackClick } from "@/hooks/useTrackClick";
import { useTrackImpression } from "@/hooks/useTrackImpression";

import { useExtensionInstall } from "./useExtensionInstall";

const DISMISSED_KEY = "promise9_extension_install_dismissed";
const OPEN_STORE_LABEL = "extension_install.open_store";
const DISMISS_LABEL = "extension_install.dismiss";

// AsyncStorage 는 비동기라 닫은 카드가 잠깐 보인다 — 웹에서만 그리므로 localStorage 를 바로 읽는다.
function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === "true";
  } catch (error) {
    console.error("[extension-install] 닫기 기록 조회 실패", error);
    return false;
  }
}

function saveDismissed() {
  try {
    localStorage.setItem(DISMISSED_KEY, "true");
  } catch (error) {
    console.error("[extension-install] 닫기 기록 저장 실패", error);
  }
}

interface ExtensionInstallCardProps {
  /** 바깥 여백 — 안내가 없을 때 빈자리가 남지 않게 감싸지 않고 넘긴다. */
  className?: string;
}

/** 확장 프로그램이 없는 데스크톱 Chromium 에서만 보이는 설치 안내. */
export function ExtensionInstallCard({ className }: ExtensionInstallCardProps) {
  // 안내를 닫았어도 설정 > 서비스로 설치하고 홈에 돌아오면 알려야 해서 훅은 늘 부른다.
  const { canInstall, openStore } = useExtensionInstall();
  return canInstall ? (
    <DismissibleNotice className={className} onInstall={openStore} />
  ) : null;
}

interface DismissibleNoticeProps extends ExtensionInstallCardProps {
  onInstall: () => void;
}

// 웹 스토어 정책상 무엇을 왜 설치하는지가 스토어 링크보다 앞에 있어야 한다.
function DismissibleNotice({
  className = "",
  onInstall,
}: DismissibleNoticeProps) {
  const [isDismissed, setIsDismissed] = useState(readDismissed);
  const trackOpenStore = useTrackClick(OPEN_STORE_LABEL);
  const trackDismiss = useTrackClick(DISMISS_LABEL);
  // InlineNotice 의 버튼에는 ref 를 걸 수 없어 안내 전체의 노출로 잰다. 웹 관찰기는 요소마다
  // 라벨 하나만 기억해서, 두 라벨을 바깥(여백 포함)과 안쪽(안내) View 에 나눠 건다.
  const openStoreImpressionRef = useTrackImpression(OPEN_STORE_LABEL);
  const dismissImpressionRef = useTrackImpression(DISMISS_LABEL);
  if (isDismissed) return null;

  return (
    <View ref={openStoreImpressionRef} className={`px-5 ${className}`}>
      <View ref={dismissImpressionRef}>
        <InlineNotice
          message="보고 있는 페이지를 바로 저장해 보세요"
          description="Chrome 확장 프로그램으로 링크 복사 없이 쉽게 저장할 수 있어요"
          action={{
            label: "확장 프로그램 설치",
            onPress: () => {
              trackOpenStore();
              onInstall();
            },
          }}
          onDismiss={() => {
            trackDismiss();
            saveDismissed();
            setIsDismissed(true);
          }}
        />
      </View>
    </View>
  );
}
