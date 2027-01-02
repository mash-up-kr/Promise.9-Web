import { Icon } from "@promise9/ui/icon/Icon";
import { Text } from "@promise9/ui/text/Text";
import { Image, type ImageLoadEventData } from "expo-image";
import { ArrowUpRight } from "lucide-react-native";
import { useState } from "react";
import {
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { tv } from "@/lib/tv";

// 페이지 인디케이터 닷 — 현재 페이지만 불투명(100), 나머지는 30%.
const indicatorDot = tv({
  base: "size-[5px] rounded-full",
  variants: {
    active: {
      true: "bg-opacity-white-100",
      false: "bg-opacity-white-30",
    },
  },
});

// 대표 이미지는 원본 비율을 따른다: 가로형은 부모 컨테이너 가로폭 100%(좌우 패딩은
// 상위에서 처리), 세로형은 240 고정.
const PORTRAIT_WIDTH = 240;
// 로드 전 기본 비율(가로형 Figma 335×235 기준) — og-image 대부분 landscape.
const DEFAULT_ASPECT_RATIO = 335 / 235;
// 플레이스홀더 박스 비율(Figma no-thumbnail 335×200).
const PLACEHOLDER_ASPECT_RATIO = 335 / 200;
const PLACEHOLDER_ICON_SIZE = 72;
const BLUR_RADIUS = 2.4;
// 썸네일 없음 플레이스홀더 일러스트(투명 240×240) — Illustration 은 빈상태/에러 전용이라 직접 require.
const PLACEHOLDER_SOURCE = require("@/assets/images/no-thumbnail.png");

export interface LinkThumbnailProps {
  /** 대표 이미지들. 0장이면 플레이스홀더, 1장이면 단일, 2장 이상이면 캐러셀. */
  imageUrls: string[];
  /** 우하단 '링크 열기' 버튼 — 여는 방식(확인·실패 안내)은 호출부가 정한다. */
  onOpenOriginal: () => void;
}

// 우하단 '링크 열기 ↗' 버튼 — 플레이스홀더·단일·캐러셀 공통(시안 3-1 Open Link Button).
function OpenOriginalButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="링크 열기"
      onPress={onPress}
      // 높이 36 에 누르는 영역 44.
      hitSlop={4}
      className="absolute right-4 bottom-4 h-9 flex-row items-center gap-1 rounded-full bg-opacity-black-60 pr-2.5 pl-3 active:bg-opacity-black-80"
    >
      <Text variant="label-2-semibold" className="text-opacity-white-100">
        링크 열기
      </Text>
      {/* 시안은 16 프레임에 8.7px 화살표 — ArrowUpRight 글리프는 크기의 10/24 라 21 로 그려 16 칸 가운데 둔다. */}
      <View className="size-4 items-center justify-center">
        <Icon
          iconNode={ArrowUpRight}
          size={21}
          className="text-icon-normal"
          strokeWidth={1.3}
        />
      </View>
    </Pressable>
  );
}

export function LinkThumbnail({
  imageUrls,
  onOpenOriginal,
}: LinkThumbnailProps) {
  // 못 불러온 URL(만료된 CDN·404)은 뺀다 — 한 장이면 플레이스홀더로, 여러 장이면 나머지만 보여준다.
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const markFailed = (uri: string) => {
    setFailedUrls((prev) => (prev.includes(uri) ? prev : [...prev, uri]));
  };
  const urls = imageUrls.filter((uri) => !failedUrls.includes(uri));

  if (urls.length === 0) {
    return <ThumbnailPlaceholder onOpenOriginal={onOpenOriginal} />;
  }
  if (urls.length === 1) {
    return (
      <SingleThumbnail
        imageUrl={urls[0]}
        onOpenOriginal={onOpenOriginal}
        onError={() => markFailed(urls[0])}
      />
    );
  }
  return (
    <ThumbnailCarousel
      imageUrls={urls}
      onOpenOriginal={onOpenOriginal}
      onImageError={markFailed}
    />
  );
}

// 썸네일 없음 — 어두운 박스 가운데 일러스트 + 원문 이동 버튼.
function ThumbnailPlaceholder({
  onOpenOriginal,
}: {
  onOpenOriginal: () => void;
}) {
  return (
    <View
      className="w-full items-center justify-center self-center overflow-hidden rounded-[20px] bg-background-thumbnail"
      style={{ aspectRatio: PLACEHOLDER_ASPECT_RATIO }}
    >
      <Image
        testID="thumb-placeholder"
        source={PLACEHOLDER_SOURCE}
        contentFit="contain"
        style={{ width: PLACEHOLDER_ICON_SIZE, height: PLACEHOLDER_ICON_SIZE }}
      />
      <OpenOriginalButton onPress={onOpenOriginal} />
    </View>
  );
}

// 단일 이미지 — 로드 후 실제 치수로 가로/세로형 판정(세로형은 흐린 배경으로 여백을 메운다).
function SingleThumbnail({
  imageUrl,
  onOpenOriginal,
  onError,
}: {
  imageUrl: string;
  onOpenOriginal: () => void;
  onError: () => void;
}) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null,
  );

  function handleLoad({ source }: ImageLoadEventData) {
    setSize({ width: source.width, height: source.height });
  }

  const isPortrait = size != null && size.height > size.width;
  const boxWidth: number | `${number}%` = isPortrait ? PORTRAIT_WIDTH : "100%";
  const aspectRatio =
    size != null ? size.width / size.height : DEFAULT_ASPECT_RATIO;

  return (
    <View
      className="self-center overflow-hidden rounded-[20px] bg-background-thumbnail"
      style={{ width: boxWidth, aspectRatio }}
    >
      {/* 세로형: 같은 이미지를 흐리게 깔아 배경을 메운다 (Figma 30:899, blur 2.4 · opacity 0.5) */}
      {isPortrait && (
        <Image
          testID="thumb-blur"
          source={{ uri: imageUrl }}
          contentFit="cover"
          blurRadius={BLUR_RADIUS}
          style={[StyleSheet.absoluteFill, { opacity: 0.5 }]}
        />
      )}

      {/* 전경: 원본 이미지. 로드 완료 시 실제 치수를 받아 세로/가로 판정에 쓴다. */}
      <Image
        testID="thumb-image"
        source={{ uri: imageUrl }}
        contentFit="cover"
        style={StyleSheet.absoluteFill}
        onLoad={handleLoad}
        onError={onError}
      />

      <OpenOriginalButton onPress={onOpenOriginal} />
    </View>
  );
}

// 여러 장 — 가로 페이징 캐러셀 + 하단 페이지 인디케이터.
function ThumbnailCarousel({
  imageUrls,
  onOpenOriginal,
  onImageError,
}: {
  imageUrls: string[];
  onOpenOriginal: () => void;
  onImageError: (uri: string) => void;
}) {
  const [page, setPage] = useState(0);
  // 초기 폭을 화면 폭으로 추정해 첫 페인트의 width:0 깜빡임을 없앤다. onLayout 이 실제 폭으로 보정한다.
  const { width: windowWidth } = useWindowDimensions();
  const [width, setWidth] = useState(windowWidth);

  const handleLayout = (event: LayoutChangeEvent) => {
    setWidth(event.nativeEvent.layout.width);
  };

  const handleScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement } = event.nativeEvent;
    if (layoutMeasurement.width > 0) {
      setPage(Math.round(contentOffset.x / layoutMeasurement.width));
    }
  };

  return (
    <View className="w-full self-center">
      <View
        onLayout={handleLayout}
        className="overflow-hidden rounded-[20px] bg-background-thumbnail"
        style={{ aspectRatio: DEFAULT_ASPECT_RATIO }}
      >
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={handleScrollEnd}
        >
          {imageUrls.map((uri) => (
            <Image
              key={uri}
              testID="thumb-image"
              source={{ uri }}
              contentFit="cover"
              style={{ width, height: "100%" }}
              onError={() => onImageError(uri)}
            />
          ))}
        </ScrollView>
        <OpenOriginalButton onPress={onOpenOriginal} />
      </View>

      {/* 페이지 인디케이터 (Figma no-thumbnail Indicators, 5px 닷) */}
      <View className="mt-2 flex-row justify-center gap-1.5">
        {imageUrls.map((uri, index) => (
          <View
            key={uri}
            testID="thumb-indicator"
            className={indicatorDot({ active: index === page })}
          />
        ))}
      </View>
    </View>
  );
}
