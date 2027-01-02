import { HStack } from "@promise9/ui/hstack/HStack";
import { Text } from "@promise9/ui/text/Text";
import { VStack } from "@promise9/ui/vstack/VStack";
import type { Link } from "@shared/types/link.types";
import { useRouter } from "expo-router";
import { ScrollView } from "react-native";
import { linkDetailHref } from "@/constants/routes.constants";

import { RecentLinkCard } from "./RecentLinkCard";

export interface RecentLinksSectionProps {
  links: Link[];
}

/** 최근 본 링크 섹션 — 작은 링크 카드를 가로로 넘기는 캐러셀. 링크가 없으면 렌더하지 않는다. */
export function RecentLinksSection({ links }: RecentLinksSectionProps) {
  const router = useRouter();

  if (links.length === 0) {
    return null;
  }

  return (
    <VStack className="gap-4">
      <Text variant="heading-2">최근 본 링크</Text>
      {/* 시안 12:4233 — 좌측 여백은 두고 우측은 화면 끝까지 이어진다. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="-mr-5"
      >
        <HStack className="gap-3">
          {links.map((link) => (
            <RecentLinkCard
              key={link.linkId}
              link={link}
              onPress={() => router.push(linkDetailHref(String(link.linkId)))}
            />
          ))}
        </HStack>
      </ScrollView>
    </VStack>
  );
}
