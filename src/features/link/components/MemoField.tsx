import {
  BottomSheetTextInput,
  useBottomSheetInternal,
} from "@gorhom/bottom-sheet";
import { type RefAttributes, useCallback, useMemo } from "react";
import type { TextInput, TextInputProps } from "react-native";
import { TextInput as GestureTextInput } from "react-native-gesture-handler";
import { mergeRefs } from "react-simplikit";

import { isWeb } from "@/constants/platform.constants";

import { MemoFieldBase, type MemoFieldBaseProps } from "./MemoFieldBase";

export type MemoFieldProps = Omit<MemoFieldBaseProps, "Input">;

export function MemoField(props: MemoFieldProps) {
  // gorhom 은 BottomSheetTextInput 이 포커스를 알려줘야 키보드에 맞춰 시트를 올린다 —
  // 시트 안에서만 그 입력을 쓰고, 상세 화면처럼 시트 밖에서는 일반 TextInput 을 유지한다.
  const isInsideSheet = Boolean(useBottomSheetInternal(true));
  return (
    <MemoFieldBase
      {...props}
      Input={isInsideSheet ? SheetTextInput : undefined}
    />
  );
}

// gorhom 은 ref 를 `TextInput | undefined` 로 선언해 RN TextInput 의 ref 와 타입이 어긋난다 —
// RN TextInput 과 같은 계약(props·ref)으로 감싸 넘긴다.
export function SheetTextInput({
  ref,
  ...props
}: TextInputProps & RefAttributes<TextInput>) {
  const mergedRef = useMemo(() => mergeRefs(ref), [ref]);
  const handleRef = useCallback(
    (node: TextInput | null | undefined) => mergedRef(node ?? null),
    [mergedRef],
  );
  // 웹에는 키보드 이벤트가 없어 gorhom 입력이 네이티브 핸들만 찾다가 "could not find scrollable ref!"
  // 경고를 남긴다. 글자를 끌어 선택할 때 시트가 따라 움직이지 않게 하는 gesture-handler 입력만 쓴다.
  const Input = isWeb
    ? // ref 가 컴포넌트 타입으로 선언돼 있지만 실제로는 TextInput 을 넘긴다.
      (GestureTextInput as unknown as typeof BottomSheetTextInput)
    : BottomSheetTextInput;
  return <Input {...props} ref={handleRef} />;
}
