import { ActionButton } from "@promise9/ui/action-button/ActionButton";
import { EmptyState } from "@promise9/ui/empty-state/EmptyState";
import { View } from "react-native";

import { useHeaderHeight } from "@/components/ui/header/Header";
import { Illustration } from "@/components/ui/illustration/Illustration";

interface LoadErrorProps {
  onRetry: () => void;
}

/** 화면 전체를 대신하는 조회 실패 화면(시안: 홈 오류). */
export function LoadError({ onRetry }: LoadErrorProps) {
  // 헤더가 오버레이라 그 높이만큼 내려 가운데를 맞춘다.
  const headerHeight = useHeaderHeight();

  return (
    <View
      className="flex-1 justify-center bg-background-base"
      style={{ paddingTop: headerHeight }}
    >
      <EmptyState
        illustration={<Illustration name="error" />}
        title="일시적인 오류가 발생했어요"
        description="잠시 후 다시 시도해주세요"
        action={
          <ActionButton size="small" onPress={onRetry}>
            다시 불러오기
          </ActionButton>
        }
      />
    </View>
  );
}
