import { Text } from "@promise9/ui/text/Text";
import { type RefObject, useEffect, useRef } from "react";
import {
  type GestureResponderEvent,
  Pressable,
  type TextInput,
  type TextInputProps,
  View,
} from "react-native";

import { isWeb } from "@/constants/platform.constants";

import { TitleEditButton } from "./TitleEditButton";
import { TitleField } from "./TitleField";

// 이보다 많이 움직였으면 누른 게 아니라 글자를 끌어 선택한 것으로 본다.
const TEXT_DRAG_THRESHOLD = 4;

interface LinkDetailTitleProps {
  title: string;
  numberOfLines?: number;
  /** 수정 중인 제목 — null 이면 읽기 상태. */
  draft: string | null;
  placeholder: string;
  inputRef: RefObject<TextInput | null>;
  onStart: () => void;
  onChangeDraft: (value: string) => void;
  /** 끝내기 = 저장(완료 버튼 · return · 포커스 해제). */
  onFinish: () => void;
  /** 웹에서 Esc 를 눌렀다. */
  onCancel: () => void;
}

export function LinkDetailTitle({
  title,
  numberOfLines,
  draft,
  placeholder,
  inputRef,
  onStart,
  onChangeDraft,
  onFinish,
  onCancel,
}: LinkDetailTitleProps) {
  const isEditing = draft !== null;
  const editButtonRef = useRef<View>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  // 키보드·완료 버튼으로 끝냈을 때만 포커스를 연필 버튼으로 돌려보낸다 — 다른 곳을 눌러 끝냈으면 그 포커스를 뺏지 않는다.
  const shouldRestoreFocusRef = useRef(false);

  useEffect(
    function restoreFocusToEditButton() {
      if (isEditing) {
        shouldRestoreFocusRef.current = false;
        return;
      }
      if (shouldRestoreFocusRef.current) editButtonRef.current?.focus();
    },
    [isEditing],
  );

  if (isEditing) {
    const handleKeyPress: TextInputProps["onKeyPress"] = (event) => {
      const { key } = event.nativeEvent;
      if (key === "Enter" || key === "Escape") {
        shouldRestoreFocusRef.current = true;
      }
      if (key === "Escape") onCancel();
    };

    return (
      <View className="flex-row items-start gap-2">
        <TitleField
          ref={inputRef}
          value={draft}
          onChangeText={onChangeDraft}
          onFinish={onFinish}
          onKeyPress={isWeb ? handleKeyPress : undefined}
          placeholder={placeholder}
          className="flex-1 font-pretendard-semibold text-heading-1 text-text-normal"
        />
        <TitleEditButton
          isEditing
          // 웹은 누르는 순간 입력칸이 blur 돼 onPress 까지 가지 않는다.
          onPressIn={() => {
            shouldRestoreFocusRef.current = true;
          }}
          onPress={onFinish}
        />
      </View>
    );
  }

  const handlePress = (event: GestureResponderEvent) => {
    if (isWeb && isSelectingText(pressStartRef.current, event)) return;
    onStart();
  };

  return (
    // group 은 웹의 hover 단서에만 쓴다 — 네이티브에서는 컨테이너로 취급돼, 수정 상태로 바뀔 때 자식이 다시 마운트된다.
    <View
      className={
        isWeb
          ? "group flex-row items-start gap-2"
          : "flex-row items-start gap-2"
      }
    >
      {/* 제목은 버튼으로 바꾸지 않는다 — 누르기는 지름길이고, 화면 읽기는 heading 의 '제목 수정' 동작을 쓴다. */}
      <Pressable
        accessible={false}
        tabIndex={-1}
        onPressIn={(event) => {
          pressStartRef.current = {
            x: event.nativeEvent.pageX,
            y: event.nativeEvent.pageY,
          };
        }}
        onPress={handlePress}
        className="web:-mx-1 flex-1 web:cursor-text web:rounded-lg web:px-1 web:hover:bg-opacity-white-05"
      >
        <Text
          variant="heading-1"
          numberOfLines={numberOfLines}
          accessibilityRole="header"
          aria-level={1}
          accessibilityHint="제목, 두 번 탭하면 수정"
          accessibilityActions={[{ name: "activate", label: "제목 수정" }]}
          onAccessibilityAction={onStart}
        >
          {title}
        </Text>
      </Pressable>
      {/* react-native-web 은 accessibilityActions 를 DOM 에 넘기지 않아, 웹 키보드·화면 읽기에는 실제 버튼을 둔다. */}
      {isWeb && (
        <View className="opacity-0 focus-within:opacity-100 group-hover:opacity-100">
          <TitleEditButton
            ref={editButtonRef}
            isEditing={false}
            onPress={onStart}
          />
        </View>
      )}
    </View>
  );
}

function isSelectingText(
  pressStart: { x: number; y: number } | null,
  event: GestureResponderEvent,
): boolean {
  const { pageX, pageY } = event.nativeEvent;
  const isDragged =
    pressStart !== null &&
    Math.hypot(pageX - pressStart.x, pageY - pressStart.y) >
      TEXT_DRAG_THRESHOLD;
  return isDragged || window.getSelection()?.isCollapsed === false;
}
