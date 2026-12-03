import * as Clipboard from "expo-clipboard";
import { Share } from "react-native";

import { isWeb } from "@/constants/platform.constants";

/** 공유 결과 — 클립보드로 폴백했으면 화면이 복사 성공·실패를 알려야 한다. */
export type ShareResult = "shared" | "copied" | "copy-failed";

export const COPY_FAILED_MESSAGE =
  "링크를 복사하지 못했어요. 다시 시도해주세요.";

/**
 * URL 을 OS 공유 시트로 공유한다. `text` 는 URL 과 함께 보낼 본문이다(예: 폴더 이름).
 *
 * 웹은 Web Share API 가 있는 브라우저(모바일 사파리·크롬)에서만 시트가 뜨고 데스크톱에는 없어서,
 * 없거나 실패하면 클립보드 복사로 폴백한다. 사용자가 시트를 닫은 것(AbortError)은 실패가 아니다.
 * 웹에서 `url` 을 아직 받는 중이면 시트를 열 수 없어 복사를 예약한다(copyToClipboard).
 */
export async function shareUrl(
  url: string | Promise<string>,
  text?: string,
): Promise<ShareResult> {
  if (isWeb) {
    return typeof url === "string"
      ? shareOnWeb(url, text)
      : copyResult(copyToClipboard(url));
  }

  const message = await url;
  try {
    await Share.share({ message: text ? `${text}\n${message}` : message });

    return "shared";
  } catch {
    return copyResult(copyToClipboard(message));
  }
}

async function shareOnWeb(url: string, text?: string): Promise<ShareResult> {
  const share = globalThis.navigator?.share;
  if (!share) {
    return copyResult(copyToClipboard(url));
  }

  try {
    await share.call(globalThis.navigator, { url, ...(text && { text }) });

    return "shared";
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return "shared";
    }

    return copyResult(copyToClipboard(url));
  }
}

async function copyResult(copying: Promise<boolean>): Promise<ShareResult> {
  return (await copying) ? "copied" : "copy-failed";
}

/**
 * 클립보드에 복사하고 성공 여부를 돌려준다. `url` 요청이 실패하면 그 오류로 reject 한다.
 *
 * 사파리 26 이하는 요청 응답 뒤의 쓰기를 막아, `url` 을 받는 중이면 누르는 순간 쓰기를 예약하고
 * (ClipboardItem) 값은 받은 뒤 채운다. 이 경로에서 write() 앞에 await 를 두면 다시 막힌다.
 */
export async function copyToClipboard(
  url: string | Promise<string>,
): Promise<boolean> {
  if (typeof url !== "string") {
    if (
      !isWeb ||
      typeof ClipboardItem === "undefined" ||
      !navigator.clipboard?.write
    ) {
      return copyToClipboard(await url);
    }
    const writing = navigator.clipboard.write([
      new ClipboardItem({
        "text/plain": url.then(
          (value) => new Blob([value], { type: "text/plain" }),
        ),
      }),
    ]);
    const [received, written] = await Promise.allSettled([url, writing]);
    if (received.status === "rejected") throw received.reason;

    return written.status === "fulfilled";
  }

  // expo-clipboard 의 웹 대체 복사(execCommand)는 실패해도 true 라 쓸 수 있으면 직접 쓴다.
  if (isWeb && navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(url).then(
      () => true,
      () => false,
    );
  }

  return Clipboard.setStringAsync(url).catch(() => false);
}
