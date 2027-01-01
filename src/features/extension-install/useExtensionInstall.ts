import { useEffect } from "react";
import { useSnackbar } from "@/components/ui/snackbar/SnackbarProvider";
import { snackbarPresets } from "@/components/ui/snackbar/snackbar.presets";
import { isWeb } from "@/constants/platform.constants";
import { openExternalUrl } from "@/utils/openExternalUrl";

import { EXTENSION_STORE_URL } from "./extensionInstall";
import { useCanInstallExtension } from "./useCanInstallExtension";

const OPENED_STORE_KEY = "promise9_extension_install_opened_store";
const INSTALLED_MESSAGE =
  "확장 프로그램을 설치했어요. 툴바의 퍼즐 아이콘을 눌러 링띵동을 열어 보세요.";
// TODO(#252): 스낵바 기본 노출 시간이 4초가 되면 지운다.
const INSTALLED_DURATION = 4000;

function saveOpenedStore() {
  try {
    sessionStorage.setItem(OPENED_STORE_KEY, "true");
  } catch (error) {
    console.error("[extension-install] 설치 버튼 기록 저장 실패", error);
  }
}

// 읽으면서 지워서, 홈·설정이 함께 떠 있어도 먼저 읽은 한 곳만 알린다.
function takeOpenedStore(): boolean {
  try {
    const hasOpened = sessionStorage.getItem(OPENED_STORE_KEY) === "true";
    sessionStorage.removeItem(OPENED_STORE_KEY);
    return hasOpened;
  } catch (error) {
    console.error("[extension-install] 설치 버튼 기록 조회 실패", error);
    return false;
  }
}

/** 홈 안내·설정 > 서비스의 설치 버튼. 그 버튼으로 설치하고 돌아오면 여는 방법을 한 번 알린다. */
export function useExtensionInstall() {
  const canInstall = useCanInstallExtension();
  const { show } = useSnackbar();

  useEffect(() => {
    if (!isWeb || canInstall || !takeOpenedStore()) return;
    show({
      ...snackbarPresets.success(INSTALLED_MESSAGE),
      duration: INSTALLED_DURATION,
    });
  }, [canInstall, show]);

  const openStore = () => {
    saveOpenedStore();
    openExternalUrl(EXTENSION_STORE_URL);
  };

  return { canInstall, openStore };
}
