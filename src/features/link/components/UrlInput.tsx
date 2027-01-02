import MaskedView from "@react-native-masked-view/masked-view";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { Text, TextInput, type TextInputProps, View } from "react-native";
import { isAndroid } from "@/constants/platform.constants";

const FADE_WIDTH = 48;
const CARET_AT_START = { start: 0, end: 0 };

/**
 * 저장 시트의 주소 입력 — 주소가 칸보다 길면 오른쪽 끝에서 글자가 투명해진다(시안 S-1).
 * 카드 배경이 반투명이라 단색을 덮지 않고 글자를 마스크한다.
 */
export function UrlInput({ value, onFocus, onBlur, ...props }: TextInputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [fieldWidth, setFieldWidth] = useState(0);
  const [textWidth, setTextWidth] = useState(0);
  // 입력 중에는 커서 위치의 글자가 보여야 해 흐림을 끈다.
  const isFaded = !isFocused && textWidth > fieldWidth;

  return (
    <View
      testID="url-input-field"
      onLayout={(event) => setFieldWidth(event.nativeEvent.layout.width)}
      className="min-w-0 flex-1 overflow-hidden"
    >
      {/* 마스크를 켜고 끌 때 입력칸이 다시 만들어져 포커스를 잃지 않게 항상 감싸고 모양만 바꾼다. */}
      <MaskedView
        style={{ flexDirection: "row" }}
        maskElement={
          <View className="flex-1 flex-row">
            <View className="flex-1 bg-white" />
            {isFaded && (
              <LinearGradient
                testID="url-input-fade"
                colors={["white", "transparent"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{ width: FADE_WIDTH }}
              />
            )}
          </View>
        }
      >
        <TextInput
          value={value}
          // iOS 가 넘친 글자 끝에 붙이는 말줄임표를 없앤다.
          lineBreakModeIOS="clip"
          // Android 는 포커스를 벗어나도 끝까지 스크롤된 채라, 커서를 맨 앞으로 옮겨 주소의 처음을 보여 준다.
          selection={isAndroid && !isFocused ? CARET_AT_START : undefined}
          onFocus={(event) => {
            setIsFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setIsFocused(false);
            onBlur?.(event);
          }}
          {...props}
        />
      </MaskedView>
      {/* TextInput 은 글자 폭을 알려 주지 않아, 같은 글자를 보이지 않는 넓은 칸에 그려 잰다. */}
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="absolute w-[10000px] flex-row opacity-0"
      >
        <Text
          testID="url-input-measure"
          numberOfLines={1}
          onLayout={(event) => setTextWidth(event.nativeEvent.layout.width)}
          className="font-pretendard text-body-2-reading"
        >
          {value}
        </Text>
      </View>
    </View>
  );
}
