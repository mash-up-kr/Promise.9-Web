import { HStack } from "@promise9/ui/hstack/HStack";
import { Text } from "@promise9/ui/text/Text";
import { VStack } from "@promise9/ui/vstack/VStack";
import { Pressable, ScrollView } from "react-native";

import { SearchChip } from "./SearchChip";

export interface RecentSearchesSectionProps {
  keywords: string[];
  onPressKeyword: (keyword: string) => void;
  onClearAll: () => void;
}

/** 최근 검색어 섹션 — 검색어 칩 목록과 '모두 지우기'. 검색어가 없으면 렌더하지 않는다. */
export function RecentSearchesSection({
  keywords,
  onPressKeyword,
  onClearAll,
}: RecentSearchesSectionProps) {
  if (keywords.length === 0) {
    return null;
  }

  return (
    <VStack className="gap-3">
      <HStack className="items-center justify-between">
        <Text variant="heading-2">최근 검색어</Text>
        <Pressable accessibilityRole="button" onPress={onClearAll}>
          <Text variant="body-3" className="text-text-assistive">
            모두 지우기
          </Text>
        </Pressable>
      </HStack>
      {/* 시안 ChipList — 줄바꿈 없이 한 줄 가로 스크롤. 좌우 여백 20 을 두되 화면 끝까지 스크롤된다(12:4233). */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="-mx-5"
      >
        <HStack className="gap-1.5 px-5">
          {keywords.map((keyword) => (
            <SearchChip
              key={keyword}
              keyword={keyword}
              onPress={() => onPressKeyword(keyword)}
            />
          ))}
        </HStack>
      </ScrollView>
    </VStack>
  );
}
