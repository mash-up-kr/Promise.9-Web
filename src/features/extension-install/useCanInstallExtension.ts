import { focusManager } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

import { canInstallExtension } from "./extensionInstall";

/** 스토어 탭에서 설치하고 돌아오면 바로 반영되게, 창이 다시 보일 때마다 다시 판정한다. */
export function useCanInstallExtension(): boolean {
  return useSyncExternalStore(focusManager.subscribe, canInstallExtension);
}
