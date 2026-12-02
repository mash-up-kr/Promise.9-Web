import { Skeleton } from "@promise9/ui/skeleton/Skeleton";
import { VStack } from "@promise9/ui/vstack/VStack";
import { View } from "react-native";
import { useHeaderHeight } from "@/components/ui/header/Header";
import { LINK_TILE_THUMBNAIL_RATIO } from "@/components/ui/link-card/link-grid.utils";
import { useLinkGridLayout } from "@/components/ui/link-card/useLinkGridLayout";

const ROW_COUNT = 3;

/** 링크 그리드 로딩 자리표시자 — 카드(썸네일 + 제목 두 줄)를 화면 폭에 맞는 열 수로 세 줄 채운다. */
export function SharedFolderSkeleton() {
  const headerHeight = useHeaderHeight();
  const { columns, tileWidth } = useLinkGridLayout();

  return (
    <View
      testID="shared-folder-skeleton"
      className="flex-1 flex-row flex-wrap content-start gap-x-[15px] gap-y-5 bg-background-base px-5"
      style={{ paddingTop: headerHeight + 8 }}
    >
      {Array.from({ length: columns * ROW_COUNT }).map((_, index) => (
        // 정적 목록이라 index 키가 안전하다.
        <VStack key={index} className="gap-2" style={{ width: tileWidth }}>
          <Skeleton
            className="rounded-[20px]"
            style={{ height: tileWidth * LINK_TILE_THUMBNAIL_RATIO }}
          />
          <VStack className="gap-1">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </VStack>
        </VStack>
      ))}
    </View>
  );
}
