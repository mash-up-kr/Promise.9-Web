import { Box } from "@promise9/ui/box/Box";
import { HStack } from "@promise9/ui/hstack/HStack";
import { VStack } from "@promise9/ui/vstack/VStack";
import type { Link } from "@shared/types/link.types";
import type { PressableProps } from "react-native";

import { LinkCard } from "./LinkCard";

interface LinkListItemProps extends Omit<PressableProps, "children"> {
  link: Link;
}

/** 가로형 링크 행 — 목록용. 작은 썸네일(96×96) 옆에 제목을 두고 아래에 구분선을 그린다. */
export function LinkListItem({ link, ...props }: LinkListItemProps) {
  return (
    <LinkCard.Root link={link} className="gap-2" {...props}>
      <HStack className="items-center gap-3">
        <LinkCard.Thumbnail className="size-24 rounded-2xl" />
        <VStack className="w-48 justify-center">
          <LinkCard.Title variant="body-2-normal" />
        </VStack>
      </HStack>
      <Box className="ml-[108px] h-px w-[200px] rounded-xl bg-border-divider" />
    </LinkCard.Root>
  );
}
