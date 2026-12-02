import { Stack } from "expo-router";
import { ScrollView, View } from "react-native";
import { Header } from "@/components/ui/header/Header";
import { HeaderBackButton } from "@/components/ui/header/HeaderBackButton";
import { Markdown } from "@/components/ui/markdown/Markdown";
import { ROUTES } from "@/constants/routes.constants";
import { useScreenBottomPadding } from "@/hooks/useScreenBottomPadding";

import { SUPPORT_MD } from "./support.content";

interface SupportScreenProps {
  isSignedIn: boolean;
}

export function SupportScreen({ isSignedIn }: SupportScreenProps) {
  const bottomPadding = useScreenBottomPadding();

  return (
    <View className="flex-1 bg-background-base">
      {/* 화면이 자체 헤더를 렌더하므로 네이티브 스택 헤더는 숨긴다(LegalScreen 선례). */}
      <Stack.Screen options={{ headerShown: false }} />
      <Header
        title="고객지원"
        left={
          <HeaderBackButton
            fallbackHref={isSignedIn ? ROUTES.HOME : ROUTES.LOGIN}
          />
        }
      />
      <ScrollView showsVerticalScrollIndicator={false}>
        <View className="px-5 pt-5" style={{ paddingBottom: bottomPadding }}>
          <Markdown>{SUPPORT_MD}</Markdown>
        </View>
      </ScrollView>
    </View>
  );
}
