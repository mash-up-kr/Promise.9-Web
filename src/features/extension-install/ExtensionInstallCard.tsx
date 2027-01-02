import { DismissibleNotice } from "@/components/ui/dismissible-notice/DismissibleNotice";

import { useExtensionInstall } from "./useExtensionInstall";

interface ExtensionInstallCardProps {
  /** 바깥 여백 — 안내가 없을 때 빈자리가 남지 않게 감싸지 않고 넘긴다. */
  className?: string;
}

/** 확장 프로그램이 없는 데스크톱 Chromium 에서만 보이는 설치 안내. */
export function ExtensionInstallCard({ className }: ExtensionInstallCardProps) {
  // 안내를 닫았어도 설정 > 서비스로 설치하고 홈에 돌아오면 알려야 해서 훅은 늘 부른다.
  const { canInstall, openStore } = useExtensionInstall();
  if (!canInstall) return null;

  // 웹 스토어 정책상 무엇을 왜 설치하는지가 스토어 링크보다 앞에 있어야 한다.
  return (
    <DismissibleNotice
      className={className}
      storageKey="promise9_extension_install_dismissed"
      trackingLabels={{
        action: "extension_install.open_store",
        dismiss: "extension_install.dismiss",
      }}
      message="보고 있는 페이지를 바로 저장해 보세요"
      description="Chrome 확장 프로그램으로 링크 복사 없이 쉽게 저장할 수 있어요"
      action={{ label: "확장 프로그램 설치", onPress: openStore }}
      isStackedWhenNarrow
    />
  );
}
