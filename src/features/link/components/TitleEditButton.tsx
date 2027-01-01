import { Icon } from "@promise9/ui/icon/Icon";
import { Check, Pencil } from "lucide-react-native";
import type { Ref } from "react";
import { Pressable, type PressableProps, type View } from "react-native";

interface TitleEditButtonProps extends Pick<PressableProps, "onPressIn"> {
  ref?: Ref<View>;
  isEditing: boolean;
  onPress: () => void;
}

// 보이는 크기는 32 지만 누르는 영역은 44 로 넓힌다(시안 Title Edit Button).
export function TitleEditButton({ isEditing, ...props }: TitleEditButtonProps) {
  return (
    <Pressable
      {...props}
      accessibilityRole="button"
      accessibilityLabel={isEditing ? "제목 수정 완료" : "제목 수정"}
      hitSlop={6}
      className="size-8 items-center justify-center rounded-full border border-opacity-white-05 bg-opacity-white-10"
    >
      <Icon
        iconNode={isEditing ? Check : Pencil}
        size={16}
        className="text-icon-normal"
      />
    </Pressable>
  );
}
