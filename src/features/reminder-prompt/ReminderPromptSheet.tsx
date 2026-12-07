import { ActionButton } from "@promise9/ui/action-button/ActionButton";
import { Text } from "@promise9/ui/text/Text";
import { getRefreshToken } from "@shared/api";
import {
  notificationSettingsQueries,
  useUpdateNotificationSettingsMutation,
} from "@shared/entities/user/user.notification.queries";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { SheetScreen } from "@/components/ui/sheet-screen/SheetScreen";
import { useSheetRouteNavigation } from "@/components/ui/sheet-screen/useSheetRouteNavigation";
import { useSnackbar } from "@/components/ui/snackbar/SnackbarProvider";
import { snackbarPresets } from "@/components/ui/snackbar/snackbar.presets";
import { isIOS } from "@/constants/platform.constants";
import { ROUTES } from "@/constants/routes.constants";
import { appNoticeQueries } from "@/features/app-notice/api/appNotice.queries";
import { SAVE_FAILED } from "@/features/settings/settings.constants";
import {
  getDeviceNotificationPermission,
  requestNotificationPermission,
} from "@/lib/notifications";

import { ReminderExampleCard } from "./components/ReminderExampleCard";
import {
  isReminderUndeliverable,
  REMINDER_UNDELIVERABLE_MESSAGE,
} from "./reminderDeliveryWarning";
import { REMINDER_PROMPT_COPY } from "./reminderPrompt.constants";
import { markReminderPromptShown } from "./reminderPromptStorage";

/** 리마인드를 처음 켠 뒤 푸시 알림을 권하는 시트 — OS 권한 팝업 앞에 이유를 먼저 보여 준다. */
export function ReminderPromptSheet() {
  const { closeSheet, navigateFromSheet } = useSheetRouteNavigation();
  const queryClient = useQueryClient();
  const { show, hide } = useSnackbar();
  const { mutateAsync: updateSettings } =
    useUpdateNotificationSettingsMutation();
  const [isBusy, setIsBusy] = useState(false);
  const hasRespondedRef = useRef(false);
  const isPushPendingRef = useRef(false);
  const isWarnDeferredRef = useRef(false);

  const isSingleButton =
    isIOS &&
    queryClient.getQueryData(appNoticeQueries.release().queryKey)
      ?.notificationPrompt?.iosSingleButton === true;
  // 오프라인에서도 시트가 그려져야 해서 Suspense 대신 쓴다. 모르면 메일을 약속하지 않는다.
  const { data: settings } = useQuery({
    ...notificationSettingsQueries.detail(),
    enabled: !isSingleButton,
  });
  const isEmailOn = settings?.email === true;

  // 저장 직후 떠 있는 스낵바가 시트 버튼을 가리지 않게 연 순간 한 번만 닫는다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: 마운트 시 한 번만 실행
  useEffect(() => hide(), []);

  // 시트는 다시 뜨지 않으니 닫힌 뒤 받을 채널이 없다고 확인되면 알린다. 메일 설정을 모르면 경고하지 않는다.
  const warnIfUndeliverable = async () => {
    // 권한 요청·저장 중에 닫히면 그 결과를 알아야 판정할 수 있어 enablePush 끝으로 미룬다.
    if (isPushPendingRef.current) {
      isWarnDeferredRef.current = true;
      return;
    }
    const latest = queryClient.getQueryData(
      notificationSettingsQueries.detail().queryKey,
    );
    if (!latest) return;
    try {
      const permission = await getDeviceNotificationPermission();
      // 로그인이 풀려 시트가 빠진 경우 로그인 화면 위에 띄우지 않는다(인증 가드와 같은 기준).
      if (!(await getRefreshToken())) return;
      // 이미 떴으니 hasShownPrompt 로 '곧 뜰 안내' 조건을 뺀다.
      if (
        isReminderUndeliverable({
          permission,
          isAskable: false,
          hasShownPrompt: true,
          slotOwner: null,
          settings: latest,
        })
      )
        show(
          snackbarPresets.notificationsOff(REMINDER_UNDELIVERABLE_MESSAGE, () =>
            navigateFromSheet(ROUTES.SETTINGS),
          ),
        );
    } catch (error) {
      console.error("[reminder-prompt] 알림 수신 상태 확인 실패", error);
    }
  };

  // 버튼·밀어서 닫기·배경 탭이 어느 경로로든 한 번만 닫고 기록한다.
  const close = ({ shouldWarn }: { shouldWarn: boolean }) => {
    if (hasRespondedRef.current) return;
    hasRespondedRef.current = true;
    closeSheet();
    void markReminderPromptShown();
    if (shouldWarn) void warnIfUndeliverable();
  };
  const finish = () => close({ shouldWarn: true });

  // 안드로이드 뒤로 가기는 onClose 없이 라우트를 빼서, 응답 없이 내려가도 한 번 기록한다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: 언마운트 시 한 번만 실행
  useEffect(
    () => () => {
      if (hasRespondedRef.current) return;
      hasRespondedRef.current = true;
      void markReminderPromptShown();
      void warnIfUndeliverable();
    },
    [],
  );

  const enablePush = async () => {
    if (isBusy) return;
    setIsBusy(true);
    isPushPendingRef.current = true;
    let isFailed = false;
    try {
      // 캐시가 비면 오프라인 조회가 끝나지 않으니 기다리지 않는다 — PATCH 는 보낸 채널만 바꿔 다시 켜도 안전하다.
      if (
        (await requestNotificationPermission()) === "granted" &&
        settings?.push !== true
      )
        await updateSettings({ push: true });
    } catch (error) {
      console.error("[reminder-prompt] 푸시 알림 켜기 실패", error);
      show(snackbarPresets.failed(SAVE_FAILED));
      isFailed = true;
    }
    isPushPendingRef.current = false;
    // 실패 문구를 경고로 덮지 않는다.
    close({ shouldWarn: !isFailed });
    if (isWarnDeferredRef.current && !isFailed) void warnIfUndeliverable();
  };

  return (
    <SheetScreen onClose={finish}>
      {/* 시안 간격을 그대로 쓰려고 SheetScreen 의 공통 간격 대신 한 덩어리로 둔다. */}
      <View className="pt-3">
        <View className="gap-4">
          <ReminderExampleCard />
          <View className="w-full max-w-[252px] gap-1.5 self-center">
            <Text variant="heading-2" className="text-center text-text-strong">
              {isSingleButton
                ? REMINDER_PROMPT_COPY.singleButtonTitle
                : REMINDER_PROMPT_COPY.title}
            </Text>
            <Text
              variant="body-2-reading"
              className="text-center text-text-alternative"
            >
              {isEmailOn && !isSingleButton
                ? REMINDER_PROMPT_COPY.emailOnDescription
                : REMINDER_PROMPT_COPY.description}
            </Text>
          </View>
        </View>
        <View className="mt-11 gap-2">
          <ActionButton onPress={enablePush} isLoading={isBusy}>
            {isSingleButton
              ? REMINDER_PROMPT_COPY.singleButton
              : REMINDER_PROMPT_COPY.primary}
          </ActionButton>
          {!isSingleButton && (
            <ActionButton
              variant="assistive"
              onPress={finish}
              disabled={isBusy}
            >
              {isEmailOn
                ? REMINDER_PROMPT_COPY.emailOnSecondary
                : REMINDER_PROMPT_COPY.secondary}
            </ActionButton>
          )}
        </View>
      </View>
    </SheetScreen>
  );
}
