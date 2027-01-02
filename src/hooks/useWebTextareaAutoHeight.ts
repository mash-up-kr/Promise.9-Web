import { type RefObject, useLayoutEffect } from "react";
import type { TextInput } from "react-native";
import { isWeb } from "@/constants/platform.constants";

// web(react-native-web)의 여러 줄 입력은 <textarea> 라 내용이 늘어도 자동으로 커지지 않아 직접 리사이즈한다.
export function useWebTextareaAutoHeight(
  ref: RefObject<TextInput | null>,
  value: string,
) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: value 를 직접 읽지 않고 ref 로 DOM 을 재측정하는 트리거로만 쓴다 — 값이 바뀔 때마다 다시 실행돼야 한다.
  useLayoutEffect(() => {
    if (!isWeb) return;
    const node = ref.current;
    if (!(node instanceof HTMLTextAreaElement)) return;
    node.style.height = "auto";
    node.style.height = `${node.scrollHeight}px`;
  }, [ref, value]);
}
