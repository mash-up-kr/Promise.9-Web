import { FolderIcon } from "@promise9/ui/icon/FolderIcon";
import { Icon } from "@promise9/ui/icon/Icon";
import { Text } from "@promise9/ui/text/Text";
import { folderQueries } from "@shared/entities/folder/folder.queries";
import {
  FOLDER_TONE_HEX,
  hexToFolderTone,
} from "@shared/folder/folder.constants";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react-native";
import { useEffect, useRef } from "react";
import { Pressable, View } from "react-native";
import { tv } from "@/lib/tv";

import { FolderChipScrollView } from "./FolderChipScrollView";

// 미분류 folder 아이콘 색 = folder/gray(#65656b), FolderBadge 와 동일한 Figma 기준.
const UNCLASSIFIED_ICON_COLOR = "#65656B";

// 시안 Folder Chip / SaveSheet: h40·px12·gap4, 선택=white-10 bg, 비선택=white-05 테두리만.
// 선택해도 칩 폭이 그대로이도록 테두리 폭은 두 상태 모두 두고 색만 바꾼다.
const chipStyles = tv({
  base: "h-10 flex-row items-center gap-1 rounded-full border px-3",
  variants: {
    isSelected: {
      true: "border-transparent bg-opacity-white-10",
      false: "border-opacity-white-05",
    },
  },
});

export interface FolderChipListProps {
  value: number | null;
  onChange: (folderId: number | null) => void;
  /** '폴더 추가'(+) 탭. 라우트 이동/모달 열기는 호출부가 정한다. */
  onAddFolder: () => void;
}

export function FolderChipList({
  value,
  onChange,
  onAddFolder,
}: FolderChipListProps) {
  const { data } = useSuspenseQuery(folderQueries.list());
  const folders = data.folders;

  // 시트가 열린 동안 목록에 새로 나타난 폴더는 방금 생성된 것 — 자동 선택(시안 정책).
  const knownIdsRef = useRef<Set<number> | null>(null);
  useEffect(
    function autoSelectCreatedFolder() {
      const ids = new Set(folders.map((folder) => folder.folderId));
      const known = knownIdsRef.current;
      knownIdsRef.current = ids;
      if (!known) return;
      const created = folders.find((folder) => !known.has(folder.folderId));
      if (created) onChange(created.folderId);
    },
    [folders, onChange],
  );

  return (
    <View className="gap-3">
      <View className="flex-row items-center justify-between">
        <Text variant="heading-2" className="text-text-normal">
          폴더
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="폴더 추가"
          hitSlop={8}
          onPress={onAddFolder}
        >
          <Icon
            iconNode={Plus}
            size={24}
            strokeWidth={2}
            className="text-icon-accent"
          />
        </Pressable>
      </View>
      {/* 시안은 칩 목록이 화면 오른쪽 끝까지 이어진다 — 시트의 오른쪽 여백(20)만큼 밖으로 늘리고 끝에 같은 여백을 둔다. */}
      <View className="-mr-5">
        <FolderChipScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="flex-row gap-1.5 pr-5">
            <FolderChip
              label="미분류"
              iconColor={UNCLASSIFIED_ICON_COLOR}
              isSelected={value === null}
              onPress={() => onChange(null)}
            />
            {folders.map((folder) => (
              <FolderChip
                key={folder.folderId}
                label={folder.folderName}
                iconColor={folderIconColor(folder.color)}
                isSelected={value === folder.folderId}
                onPress={() => onChange(folder.folderId)}
              />
            ))}
          </View>
        </FolderChipScrollView>
      </View>
    </View>
  );
}

// 팔레트 밖 색(기본색 #000000 등)은 보관함·링크 상세처럼 회색 폴더로 그린다.
function folderIconColor(hex: string) {
  const tone = hexToFolderTone(hex);
  return tone === "gray" ? UNCLASSIFIED_ICON_COLOR : FOLDER_TONE_HEX[tone];
}

interface FolderChipProps {
  label: string;
  iconColor: string;
  isSelected: boolean;
  onPress: () => void;
}

function FolderChip({
  label,
  iconColor,
  isSelected,
  onPress,
}: FolderChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: isSelected }}
      // react-native-web 은 accessibilityState 를 aria 속성으로 내보내지 않는다.
      aria-pressed={isSelected}
      onPress={onPress}
      className={chipStyles({ isSelected })}
    >
      <FolderIcon size={16} color={iconColor} />
      <Text
        variant="body-2-normal"
        className={isSelected ? "text-text-strong" : "text-text-alternative"}
      >
        {label}
      </Text>
    </Pressable>
  );
}
