import { HStack } from "@promise9/ui/hstack/HStack";
import { Icon } from "@promise9/ui/icon/Icon";
import { Text } from "@promise9/ui/text/Text";
import { VStack } from "@promise9/ui/vstack/VStack";
import type { Link } from "@shared/types/link.types";
import { chunk } from "es-toolkit";
import { useRouter } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { Pressable, ScrollView, View } from "react-native";
import { LinkListItem } from "@/components/ui/link-card/LinkListItem";
import {
  archiveDetailHref,
  linkDetailHref,
} from "@/constants/routes.constants";
import {
  isTutorialCard,
  tutorialTargetRef,
  useTutorialTargetAction,
} from "@/features/tutorial/tutorialTargets";

/** 한 페이지에 세로로 쌓는 카드 수 (Figma 스펙) */
const PAGE_SIZE = 3;

interface RecentSaveSectionProps {
  links: Link[];
}

/** 최근 저장 섹션 — 페이지당 3개씩 세로로 쌓아 가로로 넘기는 캐러셀. */
export function RecentSaveSection({ links }: RecentSaveSectionProps) {
  const router = useRouter();
  const pages = chunk(links, PAGE_SIZE);
  const tutorialCard = links.find((link, index) =>
    isTutorialCard(link.linkId, index === 0),
  );
  useTutorialTargetAction("recentCard", () => {
    if (tutorialCard) router.push(linkDetailHref(String(tutorialCard.linkId)));
  });

  return (
    <VStack className="gap-4">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="최근 저장 전체 보기"
        onPress={() => router.push(archiveDetailHref("all"))}
      >
        <HStack className="items-center gap-1 px-5">
          <Text variant="heading-1" className="text-text-strong">
            최근 저장
          </Text>
          <Icon
            iconNode={ChevronRight}
            size={20}
            className="text-icon-alternative"
          />
        </HStack>
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <HStack className="gap-3 px-5">
          {pages.map((page, pageIndex) => (
            <VStack key={page[0].linkId} className="gap-2">
              {page.map((link, index) => (
                // 튜토리얼 5단계는 방금 저장한 링크 카드를 강조한다.
                <View
                  key={link.linkId}
                  ref={
                    isTutorialCard(link.linkId, pageIndex === 0 && index === 0)
                      ? tutorialTargetRef("recentCard")
                      : undefined
                  }
                  collapsable={false}
                >
                  <LinkListItem
                    link={link}
                    showMeta={false}
                    onPress={() =>
                      router.push(linkDetailHref(String(link.linkId)))
                    }
                  />
                </View>
              ))}
            </VStack>
          ))}
        </HStack>
      </ScrollView>
    </VStack>
  );
}
