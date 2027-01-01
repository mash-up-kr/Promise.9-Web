import { useLayoutEffect, useRef, useState } from "react";
import { TextInput, type TextInputProps, type TextStyle } from "react-native";

// maskImage 는 웹 전용 스타일이라 RN 타입에 없다. 폭 48px 는 UrlInput.tsx 와 같다(시안 S-1).
const FADE_STYLE = {
  maskImage: "linear-gradient(to right, #000 calc(100% - 48px), transparent)",
} as TextStyle;

/** UrlInput 의 웹 구현 — masked-view 의 웹 구현은 내용을 그리지 않는 빈 스텁이라 CSS 마스크를 쓴다. */
export function UrlInput({ value, onFocus, onBlur, ...props }: TextInputProps) {
  const inputRef = useRef<TextInput>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);

  const measureOverflow = () => {
    const node: unknown = inputRef.current;
    if (!(node instanceof HTMLInputElement)) return;
    setIsOverflowing(node.scrollWidth > node.clientWidth);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: 글자가 바뀔 때마다 다시 잰다
  useLayoutEffect(measureOverflow, [value]);

  return (
    <TextInput
      ref={inputRef}
      value={value}
      onLayout={measureOverflow}
      onFocus={(event) => {
        setIsFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setIsFocused(false);
        onBlur?.(event);
      }}
      {...props}
      // 입력 중에는 커서 위치의 글자가 보여야 해 흐림을 끈다.
      style={isOverflowing && !isFocused ? FADE_STYLE : undefined}
    />
  );
}
