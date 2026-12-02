import { EmptyState } from "@promise9/ui/empty-state/EmptyState";
import type { PropsWithChildren } from "react";
import { View } from "react-native";
import { useHeaderHeight } from "@/components/ui/header/Header";
import { Illustration } from "@/components/ui/illustration/Illustration";

export function SharedFolderEmpty({ children }: PropsWithChildren) {
  // 헤더가 오버레이라 그 높이만큼 내려 가운데를 맞춘다.
  const headerHeight = useHeaderHeight();

  return (
    <View
      className="flex-1 justify-center bg-background-base"
      style={{ paddingTop: headerHeight }}
    >
      <EmptyState
        illustration={
          <Illustration name="empty-link" accessibilityLabel="담긴 링크 없음" />
        }
        title="아직 담긴 링크가 없어요"
        description="공유한 사람이 링크를 담으면 여기에 보여요."
      />
      {children}
    </View>
  );
}
