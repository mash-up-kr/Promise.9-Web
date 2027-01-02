import { Bell } from "lucide-react-native";
import { View } from "react-native";

// 시안(Reminder Icon)은 채움형 벨 — 공통 Icon 래퍼는 className 색을 stroke 로만 주입해
// fill 이 안 먹으므로, FolderIcon 과 같은 방식으로 raw hex 를 stroke·fill 에 직접 넣는다.
// 색은 리마인드 on(#E9E9EB)/off(#8A8A93) 상태를 호출부가 정한다.
export interface BellIconProps {
  size?: number;
  color?: string;
}

// 시안은 20 칸 안에 12×14 글리프를 둔다. lucide 벨은 자기 칸의 약 0.8×0.9 를 채워서
// 칸(size)은 그대로 두고 글리프만 0.75 배로 그린다(20 칸 → 약 12×14).
export function BellIcon({ size = 20, color = "#E9E9EB" }: BellIconProps) {
  return (
    <View
      style={{ width: size, height: size }}
      className="items-center justify-center"
    >
      <Bell size={size * 0.75} color={color} fill={color} />
    </View>
  );
}
