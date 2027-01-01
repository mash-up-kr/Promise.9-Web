import { ActionButton } from "@promise9/ui/action-button/ActionButton";
import { Icon } from "@promise9/ui/icon/Icon";
import { Text } from "@promise9/ui/text/Text";
import { X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { withTracking } from "@/components/analytics/withTracking";
import { openExternalUrl } from "@/utils/openExternalUrl";

import { EXTENSION_STORE_URL } from "./extensionInstall";
import { useCanInstallExtension } from "./useCanInstallExtension";

const DISMISSED_KEY = "promise9_extension_install_dismissed";

const TrackedActionButton = withTracking(ActionButton);
const TrackedPressable = withTracking(Pressable);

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
  /** 바깥 여백 — 카드가 없을 때 빈자리가 남지 않게 감싸지 않고 넘긴다. */
  className?: string;
}

/** 확장 프로그램이 없는 데스크톱 Chromium 에서만 보이는 설치 안내. */
export function ExtensionInstallCard({ className }: ExtensionInstallCardProps) {
  return useCanInstallExtension() ? (
    <DismissibleCard className={className} />
  ) : null;
}

// 웹 스토어 정책상 무엇을 왜 설치하는지가 스토어 링크보다 위에 있어야 한다.
function DismissibleCard({ className = "" }: ExtensionInstallCardProps) {
  const [isDismissed, setIsDismissed] = useState(readDismissed);
  if (isDismissed) return null;

  return (
    <View
      className={`mx-5 gap-3 rounded-2xl bg-background-list p-4 ${className}`}
    >
      <View className="flex-row items-start gap-3">
        <View className="flex-1 gap-1">
          <Text variant="body-2-normal" className="text-text-strong">
            Chrome 확장 프로그램으로 바로 저장해 보세요
          </Text>
          <Text variant="body-3" className="text-text-alternative">
            설치하면 보고 있는 페이지를 링크 복사 없이 저장할 수 있어요
          </Text>
        </View>
        <TrackedPressable
          accessibilityRole="button"
          accessibilityLabel="확장 프로그램 안내 닫기"
          tracking={{ label: "extension_install.dismiss" }}
          onPress={() => {
            saveDismissed();
            setIsDismissed(true);
          }}
          className="-m-2 p-2 active:opacity-60"
        >
          <Icon
            iconNode={X}
            size={20}
            strokeWidth={1.25}
            className="text-icon-assistive"
          />
        </TrackedPressable>
      </View>
      <View className="flex-row">
        <TrackedActionButton
          size="small"
          accessibilityRole="link"
          tracking={{ label: "extension_install.open_store" }}
          onPress={() => openExternalUrl(EXTENSION_STORE_URL)}
        >
          확장 프로그램 설치
        </TrackedActionButton>
      </View>
    </View>
  );
}
