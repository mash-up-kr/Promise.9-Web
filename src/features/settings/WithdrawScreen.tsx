import { ActionButton } from "@promise9/ui/action-button/ActionButton";
import { Text } from "@promise9/ui/text/Text";
import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import {
  AlertDialog,
  AlertDialogButton,
} from "@/components/ui/alert-dialog/AlertDialog";
import { Header } from "@/components/ui/header/Header";
import { HeaderBackButton } from "@/components/ui/header/HeaderBackButton";
import { SUPPORT_EMAIL } from "@/constants/app.constants";
import { ROUTES } from "@/constants/routes.constants";
import { useScreenBottomPadding } from "@/hooks/useScreenBottomPadding";
import { WithdrawGraphic } from "./components/WithdrawGraphic";
import { useWithdraw } from "./hooks/useWithdraw";

interface WithdrawScreenProps {
  isSignedIn: boolean;
}

export function WithdrawScreen({ isSignedIn }: WithdrawScreenProps) {
  const { withdraw, isPending } = useWithdraw();
  const [isConfirmOpen, setConfirmOpen] = useState(false);
  const closeConfirm = () => setConfirmOpen(false);
  const bottomPadding = useScreenBottomPadding();
  const router = useRouter();
  // 스토어 정책상 앱 없이도 삭제를 요청할 수 있는 웹페이지가 필요하다 — 웹에서 이 주소로
  // 직접 들어온 비로그인 방문자에게는 탈퇴 버튼 대신 절차를 안내한다.
  const isSignedOut = !isSignedIn;

  return (
    <View className="flex-1 bg-background-base">
      {/* 화면이 자체 헤더를 렌더하므로 네이티브 스택 헤더는 숨긴다(다른 상세 화면 선례). */}
      <Stack.Screen options={{ headerShown: false }} />
      <Header
        title="회원 탈퇴"
        left={
          <HeaderBackButton
            fallbackHref={isSignedIn ? ROUTES.HOME : ROUTES.LOGIN}
          />
        }
      />

      {isSignedOut ? (
        <WithdrawGuide />
      ) : (
        // 그림(200×200) 위쪽 31 은 투명 여백이라 gap-5 면 설명과 보이는 간격이 시안 약 58 이 된다.
        <View className="flex-1 items-center justify-center gap-5 px-5">
          <View className="items-center gap-1">
            <Text variant="heading-2" className="text-center text-text-strong">
              링띵동을 정말 떠나시나요?
            </Text>
            <Text variant="body-1" className="text-center text-text-neutral">
              지금까지 저장된 링크, 폴더 내역이 모두 사라져요.
            </Text>
          </View>
          <WithdrawGraphic />
        </View>
      )}

      <View className="px-5 pt-5" style={{ paddingBottom: bottomPadding }}>
        {isSignedOut ? (
          <ActionButton
            className="w-full"
            onPress={() => router.replace(ROUTES.LOGIN)}
          >
            로그인하러 가기
          </ActionButton>
        ) : (
          <ActionButton
            variant="destructive"
            className="w-full"
            onPress={() => setConfirmOpen(true)}
            isLoading={isPending}
            disabled={isPending}
          >
            탈퇴하기
          </ActionButton>
        )}
      </View>

      <AlertDialog
        isOpen={isConfirmOpen}
        onClose={closeConfirm}
        title="정말 탈퇴할까요?"
        description="탈퇴하면 되돌릴 수 없어요."
        actions={
          <>
            <AlertDialogButton
              label="취소"
              variant="secondary"
              onPress={closeConfirm}
              disabled={isPending}
            />
            <AlertDialogButton
              label="탈퇴하기"
              variant="destructive"
              onPress={() => {
                closeConfirm();
                withdraw();
              }}
              disabled={isPending}
            />
          </>
        }
      />
    </View>
  );
}

function WithdrawGuide() {
  return (
    <View className="flex-1 gap-6 px-5 pt-6">
      <Text variant="heading-2" className="text-text-strong">
        탈퇴는 로그인한 뒤 진행할 수 있어요
      </Text>
      <Text variant="body-2-reading" className="text-text-normal">
        1. 링띵동에 로그인해요{"\n"}
        2. 설정 → 회원 탈퇴로 이동해요{"\n"}
        3. 탈퇴하기를 누르면 계정과 저장한 링크·폴더가 삭제돼요
      </Text>
      <Text variant="body-2-normal" className="text-text-alternative">
        탈퇴 후 개인정보는 부정 이용 방지를 위해 30일간 보관한 뒤 파기해요.
      </Text>
      <Text variant="body-2-normal" className="text-text-alternative">
        직접 진행이 어려우면 {SUPPORT_EMAIL} 으로 탈퇴를 요청할 수 있어요.
      </Text>
    </View>
  );
}
