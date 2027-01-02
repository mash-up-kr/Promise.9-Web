import {
  type ComponentType,
  type RefAttributes,
  type RefObject,
  useLayoutEffect,
  useRef,
} from "react";
import { TextInput, type TextInputProps } from "react-native";

import { isWeb } from "@/constants/platform.constants";
import { CUSTOM_TITLE_MAX_LENGTH } from "@/features/link/link.contracts";
import { useWebTextareaAutoHeight } from "@/hooks/useWebTextareaAutoHeight";

/** 제목을 못 가져온 링크의 빈 제목 입력칸 안내(시안 G-6 · ⑤-F). */
export const EMPTY_TITLE_PLACEHOLDER = "제목을 직접 적어보세요";

// 웹 textarea 는 기본 2줄 높이다 — 한 줄에서 시작해 내용만큼 늘린다. rows 는 react-native-web 전용 prop 이라 RN 타입에 없다.
const WEB_SINGLE_ROW: { rows?: number } = isWeb ? { rows: 1 } : {};

interface TitleFieldProps extends Pick<TextInputProps, "onKeyPress"> {
  ref?: RefObject<TextInput | null>;
  /** 입력 컴포넌트 — gorhom 시트 안에서는 BottomSheetTextInput 을 넘긴다. */
  Input?: ComponentType<TextInputProps & RefAttributes<TextInput>>;
  value: string;
  onChangeText: (value: string) => void;
  /** 완료(return)와 포커스 해제 — 둘이 이어서 와 두 번 불릴 수 있다. */
  onFinish: () => void;
  placeholder: string;
  /** 글자 모양 — 저장 시트와 링크 상세가 다르다. */
  className: string;
}

export function TitleField({
  ref,
  Input = TextInput,
  value,
  onChangeText,
  onFinish,
  onKeyPress,
  placeholder,
  className,
}: TitleFieldProps) {
  const ownRef = useRef<TextInput>(null);
  const inputRef = ref ?? ownRef;
  useWebTextareaAutoHeight(inputRef, value);

  // 브라우저는 포커스를 받은 textarea 의 커서를 맨 앞에 둔다 — 네이티브처럼 맨 끝에서 시작한다(시안 G-2 · ⑤).
  useLayoutEffect(
    function moveWebCaretToEnd() {
      if (!isWeb) return;
      const node = inputRef.current;
      if (!(node instanceof HTMLTextAreaElement)) return;
      node.setSelectionRange(node.value.length, node.value.length);
    },
    [inputRef],
  );

  return (
    <Input
      ref={inputRef}
      autoFocus
      multiline
      {...WEB_SINGLE_ROW}
      value={value}
      onChangeText={onChangeText}
      onBlur={onFinish}
      onSubmitEditing={onFinish}
      onKeyPress={onKeyPress}
      submitBehavior="blurAndSubmit"
      // react-native-web 은 submitBehavior 를 읽지 않아 Enter 가 줄바꿈이 된다 — 네이티브에선 submitBehavior 가 우선한다.
      blurOnSubmit
      returnKeyType="done"
      maxLength={CUSTOM_TITLE_MAX_LENGTH}
      placeholder={placeholder}
      // placeholderTextColor 는 className 으로 못 받아 리터럴로 지정 — #ffffff4d = --color-opacity-white-30
      placeholderTextColor="#ffffff4d"
      accessibilityLabel="제목"
      className={`${className} web:outline-none`}
      // iOS 상단 여백 이슈 우회 — MemoFieldBase 와 같다
      style={{ verticalAlign: "top", padding: 0 }}
    />
  );
}
