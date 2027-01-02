import { Box } from "@promise9/ui/box/Box";
import { Icon } from "@promise9/ui/icon/Icon";
import { VStack } from "@promise9/ui/vstack/VStack";
import type { Link } from "@shared/types/link.types";
import { Check } from "lucide-react-native";
import type { PressableProps } from "react-native";
import { isWeb } from "@/constants/platform.constants";

import { LinkCard } from "./LinkCard";
import { LINK_TILE_THUMBNAIL_RATIO, LINK_TILE_WIDTH } from "./link-grid.utils";

interface LinkTileProps extends Omit<PressableProps, "children"> {
  link: Link;
  /** 대표 태그·저장 시기 라인. 홈·검색 시안은 이 라인을 끈다. */
  showMeta?: boolean;
  /** 다중 선택 모드의 선택 상태 — 썸네일에 yellow 보더·딤·체크 뱃지를 얹는다(Figma Content Card/Selected). 선택 모드가 아니면 비운다. */
  isSelected?: boolean;
  /** 카드 폭 — 그리드가 화면 폭에 맞춰 넘긴다. 썸네일은 시안 비율(160×200)을 유지한다. */
  width?: number;
}

// 선택 상태 오버레이 — 딤 + 안쪽 보더 + 체크 뱃지(Figma Content Card/Selected).
// 보더를 썸네일 바깥에 두면 선택하는 순간 타일이 커져 그리드가 밀린다(#235).
function SelectedOverlay() {
  return (
    <>
      <Box
        testID="link-tile-selected-overlay"
        className="absolute inset-0 rounded-[20px] border-2 border-yellow-300 bg-opacity-black-20"
      />
      <Box
        testID="link-tile-selected-badge"
        aria-hidden
        className="absolute top-2.5 left-2.5 size-5 items-center justify-center rounded-xl bg-yellow-300"
      >
        <Icon
          iconNode={Check}
          size={12}
          strokeWidth={1.8}
          className="text-gray-700"
        />
      </Box>
    </>
  );
}

/** 세로형 링크 카드 — 그리드·캐러셀용. 큰 썸네일(160×200) 위에 메타·제목을 쌓는다. */
export function LinkTile({
  link,
  showMeta = true,
  isSelected,
  width = LINK_TILE_WIDTH,
  ...props
}: LinkTileProps) {
  // ARIA 는 button 역할에 aria-selected 를 허용하지 않아 웹은 aria-pressed 로 알린다.
  const selectionProps = isWeb
    ? { "aria-pressed": isSelected }
    : { "aria-selected": isSelected };

  return (
    <LinkCard.Root
      link={link}
      className="gap-2"
      style={{ width }}
      {...selectionProps}
      {...props}
    >
      <Box testID="link-tile-thumbnail">
        <LinkCard.Thumbnail
          className="rounded-[20px]"
          size={{ width, height: width * LINK_TILE_THUMBNAIL_RATIO }}
        />
        {isSelected && <SelectedOverlay />}
      </Box>
      <VStack className="gap-0.5">
        {showMeta && <LinkCard.Meta />}
        <LinkCard.Title variant="body-3" />
      </VStack>
    </LinkCard.Root>
  );
}
