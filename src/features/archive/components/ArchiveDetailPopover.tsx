import { Icon } from "@promise9/ui/icon/Icon";
import { Text } from "@promise9/ui/text/Text";
import {
  ArrowDownUp,
  Check,
  ChevronDown,
  ChevronUp,
  CopyCheck,
  Ellipsis,
  Undo2,
} from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { IconButton } from "@/components/ui/icon-button/IconButton";
import { Popover } from "@/components/ui/popover/Popover";
import { PopoverMenuItem } from "@/components/ui/popover/PopoverMenuItem";

import { LINK_SORT_OPTIONS } from "../archive.constants";
import type { LinkSortOption } from "../archive.types";

// Figma "More Menu"(node 46:5948): 폭 170, 화면 우측에서 20px. 세로는 Popover 가 트리거 아래로 붙인다.
const MENU_WIDTH = 170;
const MENU_ANCHOR = { right: 20 };

// 최근 삭제 폴더에서 고를 수 있는 동작은 복구뿐이라 "선택하기" 자리가 "복구하기"가 된다
// (Figma "보관함 - 최근 삭제된 링크" 62:7583).
const SELECT_MENU_ITEM = {
  default: { icon: CopyCheck, label: "선택하기" },
  trash: { icon: Undo2, label: "복구하기" },
} as const;

export interface ArchiveDetailPopoverProps {
  sort: LinkSortOption;
  /** 기본 `default`. 최근 삭제 폴더는 `trash`. */
  variant?: keyof typeof SELECT_MENU_ITEM;
  onSortChange: (sort: LinkSortOption) => void;
  /** 선택 모드로 들어간다(최근 삭제 폴더에서는 복구할 링크를 고르는 모드). */
  onSelectMode: () => void;
}

/** 폴더 상세 헤더 "더보기" 드롭다운 — 선택하기 / 정렬(최신순·오래된 순). */
export function ArchiveDetailPopover({
  sort,
  variant = "default",
  onSortChange,
  onSelectMode,
}: ArchiveDetailPopoverProps) {
  const selectItem = SELECT_MENU_ITEM[variant];

  // 정렬 서브메뉴 펼침 여부. 메뉴를 닫으면 접어 다음에 열 때 처음 상태로 시작한다.
  const [isSortExpanded, setIsSortExpanded] = useState(false);

  return (
    <Popover
      width={MENU_WIDTH}
      anchor={MENU_ANCHOR}
      trigger={(open) => (
        <IconButton
          iconNode={Ellipsis}
          accessibilityLabel="더보기"
          // 닫을 때가 아니라 열 때 접는다 — 닫힘 통지(onClosed)는 iOS 에서 Modal 이
          // 사라진 뒤에야 오므로, 여기서 맞춰야 어느 플랫폼에서든 처음 상태로 열린다.
          onPress={() => {
            setIsSortExpanded(false);
            open();
          }}
        />
      )}
    >
      {(close) => (
        <View className="flex-col">
          <PopoverMenuItem
            icon={selectItem.icon}
            label={selectItem.label}
            onPress={() => {
              close();
              onSelectMode();
            }}
          />
          <PopoverMenuItem
            icon={ArrowDownUp}
            label="정렬"
            isHighlighted={isSortExpanded}
            trailing={
              // 시안 1:1824 · 1:1838: 화살표 중심이 메뉴 우측 끝에서 약 23 — 행의 pr-6 보다 20 더 붙인다.
              <View className="-mr-5">
                <Icon
                  iconNode={isSortExpanded ? ChevronUp : ChevronDown}
                  size={20}
                  strokeWidth={1.3}
                  className="text-opacity-white-70"
                />
              </View>
            }
            onPress={() => setIsSortExpanded((expanded) => !expanded)}
          />
          {isSortExpanded &&
            LINK_SORT_OPTIONS.map((option) => (
              <SortItem
                key={option.value}
                label={option.label}
                isSelected={option.value === sort}
                onPress={() => {
                  close();
                  onSortChange(option.value);
                }}
              />
            ))}
        </View>
      )}
    </Popover>
  );
}

interface SortItemProps {
  label: string;
  isSelected: boolean;
  onPress: () => void;
}

// 정렬 기준 행 — 아이콘 자리는 선택 여부와 무관하게 비워둬야 라벨이 흔들리지 않는다.
function SortItem({ label, isSelected, onPress }: SortItemProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: isSelected }}
      // react-native-web 은 accessibilityState 를 aria 속성으로 내보내지 않는다.
      aria-pressed={isSelected}
      onPress={onPress}
      className="h-[42px] w-full flex-row items-center gap-2.5 rounded-2xl pr-6 pl-3"
    >
      <View className="size-5 items-center justify-center">
        {isSelected && (
          <Icon iconNode={Check} size={20} className="text-icon-normal" />
        )}
      </View>
      <Text variant="body-2-normal" className="text-text-strong">
        {label}
      </Text>
    </Pressable>
  );
}
