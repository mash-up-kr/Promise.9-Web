import { clamp } from "es-toolkit";
import { type PropsWithChildren, useEffect, useRef } from "react";
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { isWeb } from "../constants/platform.constants";
import { pointerEventsStyles } from "../lib/pointerEvents";
import { tv } from "../lib/tv";
import { Text } from "../text/Text";

export const WHEEL_ITEM_HEIGHT = 44;
const WHEEL_HEIGHT = 136;
const WHEEL_PADDING = (WHEEL_HEIGHT - WHEEL_ITEM_HEIGHT) / 2;
// 행 높이가 고정이라 글자가 더 커지면 '2026년' 이 두 줄로 꺾인다.
const MAX_FONT_SCALE = 1.1;
const WEB_SNAP_DEBOUNCE_MS = 150;

export const wheelLabelStyles = tv({
  base: "font-normal font-pretendard",
  variants: {
    size: { medium: "", small: "" },
    isSelected: {
      true: "text-text-strong",
      false: "text-text-alternative",
    },
  },
  compoundVariants: [
    { size: "medium", isSelected: true, class: "text-title" },
    { size: "medium", isSelected: false, class: "text-heading-1" },
    { size: "small", isSelected: true, class: "text-heading-1" },
    { size: "small", isSelected: false, class: "text-heading-2" },
  ],
});

/** 나란히 놓인 휠들을 가운데로 모으고, 선택 행을 가로지르는 강조 막대 하나를 깐다. */
export function WheelPickerGroup({ children }: PropsWithChildren) {
  return (
    <View className="flex-row justify-center">
      <View
        testID="wheel-highlight"
        style={pointerEventsStyles.none}
        className="absolute inset-x-0 top-12 h-10 rounded-full bg-opacity-white-10"
      />
      {children}
    </View>
  );
}

export interface WheelPickerItem<T extends string | number> {
  value: T;
  label: string;
}

export interface WheelPickerProps<T extends string | number> {
  items: WheelPickerItem<T>[];
  selectedValue: T;
  onChange: (value: T) => void;
  /** 글자 크기 — 숫자 휠은 medium(기본), 오전 · 오후처럼 한글만 있는 휠은 small. */
  size?: "medium" | "small";
  testID?: string;
}

export function offsetToIndex(offsetY: number, itemCount: number): number {
  return clamp(Math.round(offsetY / WHEEL_ITEM_HEIGHT), 0, itemCount - 1);
}

export function WheelPicker<T extends string | number>({
  items,
  selectedValue,
  onChange,
  size = "medium",
  testID,
}: WheelPickerProps<T>) {
  const scrollRef = useRef<ScrollView>(null);
  const webSnapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedIndex = Math.max(
    items.findIndex((item) => item.value === selectedValue),
    0,
  );

  // 외부에서 selectedValue 가 바뀌면(초기 진입 포함) 해당 위치로 정렬한다.
  useEffect(
    function syncScrollToSelected() {
      scrollRef.current?.scrollTo({
        y: selectedIndex * WHEEL_ITEM_HEIGHT,
        animated: false,
      });
    },
    [selectedIndex],
  );

  useEffect(function clearWebSnapTimerOnUnmount() {
    return () => {
      if (webSnapTimer.current) clearTimeout(webSnapTimer.current);
    };
  }, []);

  const commit = (offsetY: number) => {
    const item = items[offsetToIndex(offsetY, items.length)];
    if (!item || item.value === selectedValue) return;
    onChange(item.value);
  };

  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    commit(e.nativeEvent.contentOffset.y);
  };

  // RN Web 은 snapToInterval·momentum 이벤트가 없어 스크롤 멈춤을 디바운스로 감지해 스냅한다.
  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!isWeb) return;
    const y = e.nativeEvent.contentOffset.y;
    if (webSnapTimer.current) clearTimeout(webSnapTimer.current);
    webSnapTimer.current = setTimeout(() => {
      const index = offsetToIndex(y, items.length);
      scrollRef.current?.scrollTo({
        y: index * WHEEL_ITEM_HEIGHT,
        animated: true,
      });
      commit(y);
    }, WEB_SNAP_DEBOUNCE_MS);
  };

  return (
    <View style={{ height: WHEEL_HEIGHT }} className="w-full">
      <ScrollView
        ref={scrollRef}
        testID={testID}
        showsVerticalScrollIndicator={false}
        snapToInterval={WHEEL_ITEM_HEIGHT}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onScroll={handleScroll}
        onMomentumScrollEnd={handleMomentumEnd}
        contentContainerStyle={{ paddingVertical: WHEEL_PADDING }}
      >
        {items.map((item) => {
          const isSelected = item.value === selectedValue;
          return (
            <Pressable
              key={String(item.value)}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              onPress={() => onChange(item.value)}
              style={{ height: WHEEL_ITEM_HEIGHT }}
              className="items-center justify-center"
            >
              <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                className={wheelLabelStyles({ size, isSelected })}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
