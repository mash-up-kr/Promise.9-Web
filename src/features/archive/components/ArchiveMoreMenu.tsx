import { ArrowDownUp, Ellipsis, Plus } from "lucide-react-native";
import { View } from "react-native";
import { IconButton } from "@/components/ui/icon-button/IconButton";
import { Popover } from "@/components/ui/popover/Popover";
import { PopoverMenuItem } from "@/components/ui/popover/PopoverMenuItem";

// Figma "More Menu"(1:1903): 화면 우측 20px 여백(더보기 버튼과 우측 끝이 맞음), 너비 170px. 세로는 Popover 가 트리거 아래로 붙인다.
const MENU_ANCHOR = { right: 20 };
const MENU_WIDTH = 170;

export interface ArchiveMoreMenuProps {
  onCreateFolder: () => void;
  onEditOrder: () => void;
}

// 보관함 헤더 "더보기" 드롭다운 — 새 폴더 만들기 / 폴더 정렬 편집.
export function ArchiveMoreMenu({
  onCreateFolder,
  onEditOrder,
}: ArchiveMoreMenuProps) {
  return (
    <Popover
      width={MENU_WIDTH}
      anchor={MENU_ANCHOR}
      trigger={(open) => (
        <IconButton
          iconNode={Ellipsis}
          accessibilityLabel="더보기"
          onPress={open}
        />
      )}
    >
      {(close) => (
        <View className="flex-col">
          <PopoverMenuItem
            icon={Plus}
            label="새 폴더 만들기"
            onPress={() => {
              close();
              onCreateFolder();
            }}
          />
          <PopoverMenuItem
            icon={ArrowDownUp}
            label="폴더 정렬 편집"
            onPress={() => {
              close();
              onEditOrder();
            }}
          />
        </View>
      )}
    </Popover>
  );
}
