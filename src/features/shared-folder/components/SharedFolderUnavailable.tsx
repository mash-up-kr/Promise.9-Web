import { ActionButton } from "@promise9/ui/action-button/ActionButton";
import { Text } from "@promise9/ui/text/Text";
import { VStack } from "@promise9/ui/vstack/VStack";
import { type Href, Stack, useRouter } from "expo-router";
import { View } from "react-native";
import { useScreenBottomPadding } from "@/hooks/useScreenBottomPadding";

interface SharedFolderUnavailableProps {
  /** 로그인 안 된 사람은 홈 대신 로그인으로 보낸다. */
  homeHref: Href;
}

export function SharedFolderUnavailable({
  homeHref,
}: SharedFolderUnavailableProps) {
  const router = useRouter();
  const bottomPadding = useScreenBottomPadding();

  return (
    <View
      className="flex-1 bg-background-base px-5"
      style={{ paddingBottom: bottomPadding }}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View className="flex-1 justify-center">
        {/* 시안(566:12360) 설명은 14/20 alternative·제목과 간격 6 이라 공용 EmptyState(15/22 neutral·4) 대신 직접 그린다. */}
        <VStack className="items-center gap-1.5 px-5">
          <Text variant="heading-2" className="text-center text-text-strong">
            더 이상 열람할 수 없는 폴더예요
          </Text>
          <Text
            variant="body-2-reading"
            className="text-center text-text-alternative"
          >
            공유가 해제되었거나 삭제된 폴더예요.
          </Text>
        </VStack>
      </View>
      {/* 히스토리를 교체해 뒤로 가기로 이 화면에 돌아오지 않게 한다. */}
      <ActionButton onPress={() => router.replace(homeHref)}>
        홈으로 이동
      </ActionButton>
    </View>
  );
}
