import { HStack } from "@promise9/ui/hstack/HStack";
import { Skeleton } from "@promise9/ui/skeleton/Skeleton";
import { VStack } from "@promise9/ui/vstack/VStack";
import type { PropsWithChildren } from "react";
import { View } from "react-native";
import { useHeaderHeight } from "@/components/ui/header/Header";

const CARD_COUNT = 2;
const LIST_ROW_COUNT = 3;
const CHIP_WIDTHS = [
  ["w-16", "w-24", "w-20", "w-28"],
  ["w-20", "w-16", "w-28", "w-20"],
];

/**
 * 홈 로딩 스켈레톤.
 *
 * 시안 정책상 콘텐츠가 가장 많은 상태(리마인드 + 키워드까지 4섹션)를 기준으로 그리고,
 * 로드가 끝나면 섹션별이 아니라 전체가 한 번에 실제 콘텐츠로 바뀐다.
 * 블록 색은 공용 Skeleton 기본값 — 시안의 흰색 5% 는 펄스가 보이지 않아 쓰지 않는다.
 */
export function HomeSkeleton() {
  const headerHeight = useHeaderHeight();

  return (
    <View style={{ paddingTop: headerHeight }}>
      <VStack className="gap-12 pt-5 pb-8">
        <SkeletonSection>
          <HStack className="gap-3 px-5">
            {Array.from({ length: CARD_COUNT }).map((_, index) => (
              <CardBlock key={index} />
            ))}
          </HStack>
        </SkeletonSection>

        <SkeletonSection>
          <VStack className="gap-2 px-5">
            {CHIP_WIDTHS.map((row, rowIndex) => (
              <HStack key={rowIndex} className="gap-1.5">
                {row.map((width, index) => (
                  <Skeleton
                    key={index}
                    variant="circular"
                    className={`h-[42px] ${width}`}
                  />
                ))}
              </HStack>
            ))}
          </VStack>
        </SkeletonSection>

        <SkeletonSection titleClassName="w-[120px]">
          <VStack className="gap-2 px-5">
            {Array.from({ length: LIST_ROW_COUNT }).map((_, index) => (
              <ListRowBlock key={index} />
            ))}
          </VStack>
        </SkeletonSection>

        <SkeletonSection>
          <VStack className="gap-10">
            <VStack className="gap-4">
              <Skeleton className="ml-5 h-6 w-24" />
              <HStack className="gap-3 px-5">
                {Array.from({ length: CARD_COUNT }).map((_, index) => (
                  <CardBlock key={index} />
                ))}
              </HStack>
            </VStack>
          </VStack>
        </SkeletonSection>
      </VStack>
    </View>
  );
}

interface SkeletonSectionProps extends PropsWithChildren {
  titleClassName?: string;
}

/** 섹션 타이틀 자리 + 본문 */
function SkeletonSection({
  titleClassName = "w-[180px]",
  children,
}: SkeletonSectionProps) {
  return (
    <VStack testID="home-skeleton-section" className="gap-4">
      <Skeleton className={`ml-5 h-7 ${titleClassName}`} />
      {children}
    </VStack>
  );
}

/** Content Card 자리 — 썸네일 160×200 + 글 3줄 */
function CardBlock() {
  return (
    <VStack className="w-40 gap-2">
      <Skeleton className="h-[200px] w-40 rounded-[20px]" />
      <VStack className="gap-1.5">
        <Skeleton className="h-3.5 w-12" />
        <Skeleton className="h-3.5 w-[140px]" />
        <Skeleton className="h-3.5 w-[100px]" />
      </VStack>
    </VStack>
  );
}

/**
 * List Card 자리 — 썸네일 96 + 제목 2줄.
 * 실제 LinkListItem 처럼 아래 구분선 자리(gap-2 + 1px)를 비워 둬, 줄 간격 113 이 같아
 * 로딩이 끝날 때 아래 섹션이 밀리지 않는다.
 */
function ListRowBlock() {
  return (
    <VStack className="gap-2">
      <HStack className="items-center gap-3">
        <Skeleton className="size-24 rounded-2xl" />
        <VStack className="gap-2">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-4 w-32" />
        </VStack>
      </HStack>
      <View className="h-px" />
    </VStack>
  );
}
