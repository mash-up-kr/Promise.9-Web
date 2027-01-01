import { Icon } from "@promise9/ui/icon/Icon";
import { Text } from "@promise9/ui/text/Text";
import { X } from "lucide-react-native";
import { Pressable, View } from "react-native";

import {
  HELP_BUBBLE_TAIL_WIDTH,
  HelpBubble,
} from "@/components/ui/help-bubble/HelpBubble";

import { TITLE_EDIT_HELP_TEXT } from "../hooks/useTitleEditHelp";

const BUBBLE_WIDTH = 260;
const CLOSE_ICON_SIZE = 14;
// 14px 아이콘을 44pt 누르는 영역으로 넓힌다.
const CLOSE_HIT_SLOP = (44 - CLOSE_ICON_SIZE) / 2;

/**
 * 제목 아래에 뜨는 제목 수정 도움말(시안 '링크 제목 수정' ④'). 어두운 배경 없이, 꼬리 끝을 제목에서 4 띄우고
 * 말풍선 왼쪽을 제목 왼쪽에 맞춘다. 부모(제목을 감싼 View)를 기준으로 절대 위치에 그린다.
 */
export function TitleEditHelpBubble({ onClose }: { onClose: () => void }) {
  return (
    <View
      pointerEvents="box-none"
      className="absolute top-full left-0 mt-1"
      style={{ width: BUBBLE_WIDTH }}
    >
      <HelpBubble
        tail={{
          direction: "up",
          left: (BUBBLE_WIDTH - HELP_BUBBLE_TAIL_WIDTH) / 2,
        }}
      >
        <View className="flex-row items-center gap-2">
          <Text variant="body-3" className="flex-1 text-gray-900">
            {TITLE_EDIT_HELP_TEXT}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="도움말 닫기"
            onPress={onClose}
            hitSlop={CLOSE_HIT_SLOP}
          >
            <Icon
              iconNode={X}
              size={CLOSE_ICON_SIZE}
              className="text-icon-alternative"
            />
          </Pressable>
        </View>
      </HelpBubble>
    </View>
  );
}
