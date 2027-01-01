import { Icon } from "@promise9/ui/icon/Icon";
import { Check, Pencil } from "lucide-react-native";
import { Pressable } from "react-native";

interface TitleEditButtonProps {
  isEditing: boolean;
  onPress: () => void;
}

// 보이는 크기는 32 지만 누르는 영역은 44 로 넓힌다(시안 Title Edit Button).
export function TitleEditButton({ isEditing, onPress }: TitleEditButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={isEditing ? "제목 수정 완료" : "제목 수정"}
      hitSlop={6}
      onPress={onPress}
      className="size-8 items-center justify-center rounded-full border border-opacity-white-05 bg-opacity-white-10"
    >
      <Icon
        iconNode={isEditing ? Check : Pencil}
        size={16}
        strokeWidth={1.5}
        className="text-icon-normal"
      />
    </Pressable>
  );
}
