import { AsyncBoundary } from "@promise9/ui/async-boundary/AsyncBoundary";
import { ListGroup } from "@promise9/ui/list-group/ListGroup";
import { ListRow } from "@promise9/ui/list-row/ListRow";
import { ListSection } from "@promise9/ui/list-section/ListSection";
import { Skeleton } from "@promise9/ui/skeleton/Skeleton";
import { Text } from "@promise9/ui/text/Text";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useAnalyticsCollection } from "@/components/analytics/AnalyticsContext";
import {
  AlertDialog,
  AlertDialogButton,
} from "@/components/ui/alert-dialog/AlertDialog";
import { Header } from "@/components/ui/header/Header";
import { HeaderBackButton } from "@/components/ui/header/HeaderBackButton";
import { useTabScreenBottomPadding } from "@/components/ui/tab-bar/useTabScreenBottomPadding";
import { APP_VERSION } from "@/constants/app.constants";
import { EXTENSION_STORE_URL } from "@/features/extension-install/extensionInstall";
import { useCanInstallExtension } from "@/features/extension-install/useCanInstallExtension";
import { openExternalUrl } from "@/utils/openExternalUrl";

import { settingsQueries } from "./api/settings.queries";
import { NotificationSection } from "./components/NotificationSection";
import { useLogout } from "./hooks/useLogout";

function ValueText({ children }: { children: string }) {
  return (
    <Text variant="body-2-normal" className="text-text-alternative">
      {children}
    </Text>
  );
}

// 이메일 값만 비동기다 — 행 골격은 항상 보여주고 값 자리만 서스펜드/폴백한다.
function EmailValue() {
  const { data: email } = useSuspenseQuery(settingsQueries.profile());
  return <ValueText>{email}</ValueText>;
}

export function SettingsScreen() {
  const router = useRouter();
  const bottomPadding = useTabScreenBottomPadding();

  const analyticsCollection = useAnalyticsCollection();
  const canInstallExtension = useCanInstallExtension();
  const { logout, isPending: isLoggingOut } = useLogout();
  const [isLogoutOpen, setLogoutOpen] = useState(false);
  const closeLogout = () => setLogoutOpen(false);
  // logout() 은 내부에서 모든 에러를 삼키고 항상 로그인 화면으로 이동하지만(화면이
  // 언마운트됨), 그 흐름이 바뀌어도 다이얼로그가 열린 채 남지 않도록 방어적으로 닫는다.
  const confirmLogout = async () => {
    try {
      await logout();
    } finally {
      closeLogout();
    }
  };

  return (
    <View className="flex-1 bg-background-base">
      <Header title="설정" left={<HeaderBackButton />} />
      <ScrollView showsVerticalScrollIndicator={false}>
        <View
          testID="settings-scroll-content"
          className="gap-12 pt-5"
          style={{ paddingBottom: bottomPadding }}
        >
          <NotificationSection />

          <ListSection title="계정">
            <ListGroup>
              <ListRow
                label="이메일"
                trailing={
                  <AsyncBoundary
                    pending={
                      <Skeleton
                        testID="email-skeleton"
                        surface="list"
                        className="h-4 w-40"
                      />
                    }
                    fallback={<ValueText>-</ValueText>}
                  >
                    <EmailValue />
                  </AsyncBoundary>
                }
              />
              <ListRow
                label="로그아웃"
                chevron
                onPress={() => setLogoutOpen(true)}
              />
              <ListRow
                label="회원 탈퇴"
                tone="destructive"
                chevron
                onPress={() => router.push("/settings/withdraw")}
              />
            </ListGroup>
          </ListSection>

          <ListSection title="서비스">
            <ListGroup>
              {canInstallExtension && (
                <ListRow
                  label="Chrome 확장 프로그램 설치하고 바로 저장하기"
                  chevron
                  onPress={() => openExternalUrl(EXTENSION_STORE_URL)}
                />
              )}
              <ListRow
                label="서비스 이용약관"
                chevron
                onPress={() => router.push("/settings/terms")}
              />
              <ListRow
                label="개인정보처리방침"
                chevron
                onPress={() => router.push("/settings/privacy")}
              />
              {analyticsCollection && (
                <ListRow
                  label="이용 통계 수집"
                  toggle={{
                    value: analyticsCollection.isCollecting,
                    onChange: analyticsCollection.setCollecting,
                  }}
                />
              )}
              <ListRow
                label="버전 정보"
                trailing={<ValueText>{`v${APP_VERSION}`}</ValueText>}
              />
            </ListGroup>
          </ListSection>
        </View>
      </ScrollView>

      <AlertDialog
        isOpen={isLogoutOpen}
        onClose={closeLogout}
        title="로그아웃 하시겠어요?"
        actions={
          <>
            <AlertDialogButton
              label="취소"
              variant="secondary"
              onPress={closeLogout}
              disabled={isLoggingOut}
            />
            <AlertDialogButton
              label="로그아웃"
              variant="primary"
              onPress={confirmLogout}
              disabled={isLoggingOut}
            />
          </>
        }
      />
    </View>
  );
}
