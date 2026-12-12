import { Icon, type IconComponent } from "@promise9/ui/icon/Icon";
import { Text } from "@promise9/ui/text/Text";
import { folderQueries } from "@shared/entities/folder/folder.queries";
import { useQuery } from "@tanstack/react-query";
import { Link2Off, Pencil, Share, Trash2 } from "lucide-react-native";
import { useRef } from "react";
import { Pressable, View } from "react-native";
import { Popover } from "@/components/ui/popover/Popover";
import { isWeb } from "@/constants/platform.constants";

import type { ArchiveFolder } from "../archive.types";
import { FolderItem } from "./FolderItem";

// Figma "More Menu" (node 46:5976): 170 폭, 화면 좌측에서 74px.
// 세로 위치(누른 행 아래, 공간 부족 시 위)는 Popover 가 트리거를 재서 잡는다.
const MENU_WIDTH = 170;
const LONG_PRESS_ANCHOR = { left: 74 };
// 웹은 행 오른쪽 "..." 버튼이 트리거라 메뉴도 그 옆에 붙는다. 버튼이 행 오른쪽 끝에서
// 일정 거리에 있으므로, 컬럼 폭이 달라져도 따라가도록 좌측이 아닌 우측 기준으로 잡는다.
const MORE_BUTTON_ANCHOR = { right: 78 };

export interface FolderContextMenuProps {
  folder: ArchiveFolder;
  onOpenFolder: () => void;
  onEdit: () => void;
  /** 공유 중이면 지금 토큰, 아니거나 아직 모르면 null. */
  onShare: (shareToken: string | null) => void;
  onStopSharing: () => void;
  onDelete: () => void;
}

/** 내 폴더 행 + 롱프레스 컨텍스트 메뉴(폴더 편집 / 폴더 공유 / 공유 끄기 / 삭제). */
export function FolderContextMenu({
  folder,
  onOpenFolder,
  onEdit,
  onShare,
  onStopSharing,
  onDelete,
}: FolderContextMenuProps) {
  // 편집 시트·삭제 다이얼로그는 또 다른 모달이라 메뉴가 사라지는 도중에 띄우면 나타나지 않는다.
  // 고른 동작을 여기 담아뒀다가 팝오버가 완전히 닫힌 뒤에 실행한다.
  const pendingActionRef = useRef<(() => void) | null>(null);

  const selectAction = (close: () => void, action: () => void) => {
    pendingActionRef.current = action;
    close();
  };

  const runPendingAction = () => {
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    action?.();
  };

  return (
    <Popover
      width={MENU_WIDTH}
      anchor={isWeb ? MORE_BUTTON_ANCHOR : LONG_PRESS_ANCHOR}
      closeAccessibilityLabel="폴더 메뉴 닫기"
      onClosed={runPendingAction}
      trigger={(open) => (
        <FolderItem
          name={folder.name}
          count={folder.count}
          tone={folder.tone}
          isShared={folder.isShared}
          onPress={onOpenFolder}
          // 웹은 hover 로 뜨는 "..." 클릭, 모바일은 롱프레스 (Figma archive / context-menu).
          onLongPress={isWeb ? undefined : open}
          onMorePress={isWeb ? open : undefined}
        />
      )}
    >
      {(close) => (
        <FolderMenuItems
          folderId={folder.id}
          onEdit={() => selectAction(close, onEdit)}
          onShare={(shareToken) =>
            selectAction(close, () => onShare(shareToken))
          }
          onStopSharing={() => selectAction(close, onStopSharing)}
          onDelete={() => selectAction(close, onDelete)}
        />
      )}
    </Popover>
  );
}

interface FolderMenuItemsProps
  extends Pick<
    FolderContextMenuProps,
    "onEdit" | "onShare" | "onStopSharing" | "onDelete"
  > {
  folderId: string;
}

// 목록 응답엔 공유 여부가 없어 메뉴가 열릴 때 상세를 조회한다. 응답 전·실패 시엔 공유 전 메뉴로 둔다.
function FolderMenuItems({
  folderId,
  onEdit,
  onShare,
  onStopSharing,
  onDelete,
}: FolderMenuItemsProps) {
  const { data } = useQuery(folderQueries.detail(folderId));
  const shareToken = data?.shareToken ?? null;

  return (
    <View className="flex-col gap-4">
      <MenuItem icon={Pencil} label="폴더 편집" onPress={onEdit} />
      <MenuItem
        icon={Share}
        label="폴더 공유"
        onPress={() => onShare(shareToken)}
      />
      {shareToken && (
        <MenuItem icon={Link2Off} label="공유 끄기" onPress={onStopSharing} />
      )}
      <MenuItem icon={Trash2} label="삭제" destructive onPress={onDelete} />
    </View>
  );
}

interface MenuItemProps {
  icon: IconComponent;
  label: string;
  destructive?: boolean;
  onPress: () => void;
}

function MenuItem({ icon, label, destructive, onPress }: MenuItemProps) {
  const tone = destructive ? "text-[#ec5656]" : "text-icon-normal";
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="w-full flex-row items-center gap-3 px-5"
    >
      <Icon iconNode={icon} size={20} className={tone} />
      <Text
        variant="body-2-normal"
        className={destructive ? "text-[#ec5656]" : "text-text-strong"}
      >
        {label}
      </Text>
    </Pressable>
  );
}
