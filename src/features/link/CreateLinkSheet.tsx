import { zodResolver } from "@hookform/resolvers/zod";
import { AsyncBoundary } from "@promise9/ui/async-boundary/AsyncBoundary";
import { InputField, InputSlot } from "@promise9/ui/input/Input";
import { pointerEventsStyles } from "@promise9/ui/lib/pointerEvents";
import { Text } from "@promise9/ui/text/Text";
import { ANALYTICS_EVENTS } from "@shared/analytics/analytics.events";
import {
  getDuplicateLinkId,
  isAlreadySavedLinkError,
} from "@shared/entities/link/link.errors";
import {
  linkQueries,
  useCreateLinkMutation,
} from "@shared/entities/link/link.queries";
import {
  LINK_URL_ERROR_MESSAGES,
  PASTE_LINK_NOT_FOUND_MESSAGE,
} from "@shared/link/link.constants";
import { findLinkInText, normalizeLinkUrl } from "@shared/link/link.utils";
import { useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams, useRouter } from "expo-router";
import { type ComponentType, useEffect, useState } from "react";
import {
  type Control,
  Controller,
  type UseFormSetValue,
  useForm,
  useWatch,
} from "react-hook-form";
import { Keyboard, View } from "react-native";
import { useAnalytics } from "@/components/analytics/AnalyticsContext";
import {
  BottomSheetHeader,
  type HeaderButtonProps,
} from "@/components/ui/bottom-sheet/BottomSheetHeader";
import { useSheetDismiss } from "@/components/ui/bottom-sheet/useSheetDismiss";
import { SheetScreen } from "@/components/ui/sheet-screen/SheetScreen";
import { useSheetRouteNavigation } from "@/components/ui/sheet-screen/useSheetRouteNavigation";
import {
  type SnackbarOptions,
  useSnackbar,
} from "@/components/ui/snackbar/SnackbarProvider";
import { snackbarPresets } from "@/components/ui/snackbar/snackbar.presets";
import { isWeb } from "@/constants/platform.constants";
import {
  decodeSharedUrl,
  linkDetailHref,
  ROUTES,
} from "@/constants/routes.constants";
import { requestReviewAfterSave } from "@/features/app-notice/reviewPrompt";
import { FolderChipList } from "@/features/link/components/FolderChipList";
import { LinkPreviewCard } from "@/features/link/components/LinkPreviewCard";
import { LinkSaveHeaderButton } from "@/features/link/components/LinkSaveHeaderButton";
import {
  MemoField,
  SheetTextInput,
} from "@/features/link/components/MemoField";
import { ReminderSection } from "@/features/link/components/ReminderSection";
import { UrlInput } from "@/features/link/components/UrlInput";
import {
  type CreateLinkForm,
  createLinkSchema,
  linkUrlSchema,
} from "@/features/link/link.contracts";
import { toCustomTitle } from "@/features/link/link.utils";
import {
  isPastReminder,
  toReminderAtIso,
} from "@/features/link/reminder.utils";
import { markTitleEditHelpDone } from "@/features/link/titleEditHelpStorage";
import {
  checkReminderDelivery,
  REMINDER_UNDELIVERABLE_MESSAGE,
  type ReminderDeliveryStatus,
} from "@/features/reminder-prompt/reminderDeliveryWarning";
import { requestReminderPrompt } from "@/features/reminder-prompt/useReminderPromptGate";
import { markShareGuidePending } from "@/features/share-guide/shareGuideStorage";
import { TutorialOverlay } from "@/features/tutorial/components/TutorialOverlay";
import { TutorialReminderSection } from "@/features/tutorial/components/TutorialReminderSection";
import {
  advanceTutorial,
  getTutorialState,
  markTutorialSaved,
} from "@/features/tutorial/tutorialStore";
import {
  tutorialTargetRef,
  useTutorialTargetAction,
} from "@/features/tutorial/tutorialTargets";
import { useTrackClick } from "@/hooks/useTrackClick";

export function CreateLinkSheet() {
  const analytics = useAnalytics();
  const queryClient = useQueryClient();
  const router = useRouter();
  const { closeSheet, navigateFromSheet } = useSheetRouteNavigation();
  const { show } = useSnackbar();
  // 시트를 연 채로 알린다 — 입력하다 바로 저장하면 키보드가 올라온 채라 시트 아래쪽 스낵바가 가려 먼저 내린다.
  const showInSheet = (options: SnackbarOptions) => {
    Keyboard.dismiss();
    show(options);
  };
  // 튜토리얼 1단계의 + 로 열렸으면 연습용 링크를 채운 튜토리얼 시트다.
  // 공유 익스텐션에서 로그인 인계로 들어오면 URL 을 이미 알고 있다 — 필드·프리뷰를 채워 시작한다.
  const { share } = useLocalSearchParams<{ share?: string }>();
  const [isTutorial] = useState(() => getTutorialState().step === 1 && !share);
  const initialUrl = isTutorial
    ? getTutorialState().linkUrl
    : (decodeSharedUrl(share) ?? "");
  const parsedInitialUrl = linkUrlSchema.safeParse(initialUrl);
  const { control, handleSubmit, setValue } = useForm<CreateLinkForm>({
    resolver: zodResolver(createLinkSchema),
    mode: "onChange",
    defaultValues: {
      url: initialUrl,
      folderId: null,
      reminder: null,
      memo: "",
      customTitle: null,
      previewUrl: parsedInitialUrl.success ? parsedInitialUrl.data : "",
    },
  });
  const createLinkMutation = useCreateLinkMutation({
    onSuccess: () => {
      analytics.trackEvent(
        {
          event_name: ANALYTICS_EVENTS.LINK_SAVED,
          custom_data: {
            entry_point: isTutorial ? "onboarding" : "create_link_sheet",
          },
        },
        { flushSoon: true },
      );
    },
  });
  // watch() 는 안정 참조 prop 경유 시 React Compiler 메모이제이션에 갱신이 막힌다 —
  // useWatch 는 구독 컴포넌트 자체 상태로 리렌더를 트리거해 컴파일러와 안전하다.
  const url = useWatch({ control, name: "url" });
  const isSaving = createLinkMutation.isPending;

  useEffect(
    function enterTutorialSheetStep() {
      if (isTutorial) advanceTutorial(1, 2);
    },
    [isTutorial],
  );

  // dismiss 는 gorhom 컨텍스트 안(헤더)에서만 얻을 수 있어 헤더가 이 핸들러에 주입한다.
  const save = (dismiss: () => void) =>
    handleSubmit((values) => {
      const parsedUrl = linkUrlSchema.safeParse(values.url);
      if (!parsedUrl.success) {
        // 시안 정책: 형식 오류도 실패 스낵바 — 문구는 거부 사유로, 같은 입력으로 다시 해도 소용없어 다시 시도는 뺀다.
        showInSheet(snackbarPresets.failed(parsedUrl.error.issues[0].message));
        return;
      }
      if (values.reminder && isPastReminder(values.reminder)) {
        showInSheet({
          message: "선택한 시간이 이미 지났어요. 날짜나 시간을 변경해 주세요",
        });
        return;
      }
      const originalTitle =
        queryClient.getQueryData(
          linkQueries.preview(values.previewUrl ?? "").queryKey,
        )?.title ?? null;
      // 주소를 고치고 확정(blur) 전에 저장하면 고친 제목은 이전 주소의 것이라 보내지 않는다.
      const customTitle =
        parsedUrl.data === values.previewUrl
          ? toCustomTitle(values.customTitle, originalTitle)
          : null;
      createLinkMutation.mutate(
        {
          url: parsedUrl.data,
          folderId: values.folderId,
          memo: values.memo?.trim() || null,
          customTitle,
          reminderAt: values.reminder ? toReminderAtIso(values.reminder) : null,
        },
        {
          onSuccess: (created) => {
            // 알림 수신 상태 조회가 시트 닫힘·저장 잠금을 붙들지 않게 스낵바만 그 결과를 기다린다.
            dismiss();
            if (values.reminder) requestReminderPrompt();
            // 저장을 끝낸 직후가 후기를 물어볼 유일한 자연스러운 시점이다 — 조건은 그쪽이 판단한다.
            // 튜토리얼 저장은 후기 요청 횟수에서 뺀다.
            if (isTutorial) markTutorialSaved(created.linkId);
            else requestReviewAfterSave();
            markShareGuidePending();
            // 제목을 고쳐 본 사용자에게는 상세의 제목 수정 도움말을 띄우지 않는다.
            if (customTitle !== null) markTitleEditHelpDone();
            (values.reminder
              ? checkReminderDelivery()
              : Promise.resolve<ReminderDeliveryStatus>("deliverable")
            ).then((status) => {
              // 곧 뜰 알림 안내 시트의 버튼을 가리지 않게 저장 스낵바를 생략한다.
              if (status === "promptComing") return;
              // 튜토리얼은 5단계 말풍선과 겹치는 완료 스낵바 대신 알림이 닿지 않는다는 경고만 띄운다.
              if (isTutorial && status !== "undeliverable") return;
              show(
                status === "undeliverable"
                  ? snackbarPresets.notificationsOff(
                      REMINDER_UNDELIVERABLE_MESSAGE,
                      () => navigateFromSheet(ROUTES.SETTINGS),
                    )
                  : snackbarPresets.success("링크를 저장했어요", () =>
                      navigateFromSheet(linkDetailHref(String(created.linkId))),
                    ),
              );
            });
          },
          onError: (error) => {
            // 연습용 링크를 이미 저장한 계정(응답 유실 뒤 재시도 등)은 저장된 것으로 보고 이어 간다.
            if (isTutorial && isAlreadySavedLinkError(error)) {
              dismiss();
              queryClient.invalidateQueries({
                queryKey: linkQueries.keys.lists(),
              });
              markTutorialSaved(getDuplicateLinkId(error));
              return;
            }
            if (isAlreadySavedLinkError(error)) {
              // 409 가 담아준 기존 linkId 로 '보기'를 연결한다(서버 PR #109). 없으면(구버전) 문구만.
              const duplicateLinkId = getDuplicateLinkId(error);
              showInSheet(
                snackbarPresets.duplicate(
                  "이미 저장된 링크예요",
                  duplicateLinkId != null
                    ? () =>
                        navigateFromSheet(
                          linkDetailHref(String(duplicateLinkId)),
                        )
                    : undefined,
                ),
              );
              return;
            }
            showInSheet(
              snackbarPresets.failed("저장하지 못했어요", () => save(dismiss)),
            );
          },
        },
      );
    })();

  const ReminderInput = isTutorial ? TutorialReminderSection : ReminderSection;

  const sheet = (
    <SheetScreen
      onClose={closeSheet}
      backdropPressBehavior="none"
      isLocked={isSaving || isTutorial}
      header={
        <CreateLinkSheetHeader
          ConfirmButton={
            isTutorial ? TutorialSaveHeaderButton : LinkSaveHeaderButton
          }
          isConfirmDisabled={url.trim().length === 0}
          isConfirmPending={isSaving}
          onSave={save}
        />
      }
    >
      <View
        style={isSaving ? pointerEventsStyles.none : undefined}
        className="gap-6"
      >
        <UrlPreviewField
          control={control}
          setValue={setValue}
          initialUrl={initialUrl}
          showSnackbar={showInSheet}
        />
        <AsyncBoundary pending={null} fallback={null}>
          <Controller
            control={control}
            name="folderId"
            render={({ field }) => (
              <FolderChipList
                value={field.value}
                onChange={field.onChange}
                onAddFolder={() => router.push("/create-folder")}
              />
            )}
          />
        </AsyncBoundary>
        <Controller
          control={control}
          name="reminder"
          render={({ field }) => (
            <ReminderInput value={field.value} onChange={field.onChange} />
          )}
        />
        <Controller
          control={control}
          name="memo"
          render={({ field }) => (
            <MemoField memo={field.value ?? ""} onChangeMemo={field.onChange} />
          )}
        />
      </View>
    </SheetScreen>
  );

  return (
    <>
      {isTutorial ? (
        // 튜토리얼 중엔 화면 읽기가 시트 뒤 요소를 실행하지 못하게 숨긴다(iOS 는 오버레이의 accessibilityViewIsModal).
        <View
          className="flex-1"
          importantForAccessibility="no-hide-descendants"
        >
          {sheet}
        </View>
      ) : (
        sheet
      )}
      {isTutorial && <TutorialOverlay scope="sheet" onSkip={closeSheet} />}
    </>
  );
}

// 튜토리얼 4단계 스포트라이트가 저장 버튼 위치를 잴 수 있게 감싼다.
function TutorialSaveHeaderButton(props: HeaderButtonProps) {
  const trackClick = useTrackClick("link.save");
  useTutorialTargetAction("save", () => {
    if (props.isDisabled || props.isPending) return;
    trackClick();
    props.onPress();
  });

  return (
    <View ref={tutorialTargetRef("save")} collapsable={false}>
      <LinkSaveHeaderButton {...props} />
    </View>
  );
}

interface CreateLinkSheetHeaderProps {
  ConfirmButton: ComponentType<HeaderButtonProps>;
  isConfirmDisabled: boolean;
  isConfirmPending: boolean;
  onSave: (dismiss: () => void) => void;
}

// header prop 을 통해 렌더되지만 SheetShell 이 gorhom BottomSheet 안에 그리므로
// useSheetDismiss 를 여기서 얻어 취소·저장 핸들러에 연결할 수 있다.
function CreateLinkSheetHeader({
  ConfirmButton,
  isConfirmDisabled,
  isConfirmPending,
  onSave,
}: CreateLinkSheetHeaderProps) {
  const dismiss = useSheetDismiss();

  return (
    <View
      style={isConfirmPending ? pointerEventsStyles.none : undefined}
      className="bg-gray-900"
    >
      <BottomSheetHeader
        title="링크 저장"
        ConfirmButton={ConfirmButton}
        onCancel={dismiss}
        onConfirm={() => onSave(dismiss)}
        isConfirmDisabled={isConfirmDisabled}
        isConfirmPending={isConfirmPending}
      />
    </View>
  );
}

interface UrlPreviewFieldProps {
  control: Control<CreateLinkForm>;
  setValue: UseFormSetValue<CreateLinkForm>;
  initialUrl: string;
  showSnackbar: (options: SnackbarOptions) => void;
}

// 시안 통합 카드: previewUrl 이 있으면 LinkPreviewCard(셸 없이) + URL 입력을 하나의 라운드
// 컨테이너로 합치고(frame-skeleton/save-success), 없으면 URL 입력 하나만 보인다(frame-empty).
function UrlPreviewField({
  control,
  setValue,
  initialUrl,
  showSnackbar,
}: UrlPreviewFieldProps) {
  // 클립보드를 자동으로 읽으면 iOS 가 시트를 열 때마다 붙여넣기 권한 팝업을 띄운다.
  // 존재 확인(hasStringAsync)은 팝업이 없으므로 버튼 노출만 결정하고, 실제 읽기는
  // 사용자가 붙여넣기를 눌렀을 때만 한다. 웹은 존재 확인조차 권한 프롬프트를
  // 유발해 버튼을 항상 노출한다.
  const [canPaste, setCanPaste] = useState(isWeb);
  // 프리뷰는 확정된 유효 URL 에 대해서만 조회한다. previewUrl 은 폼 상태.
  // watch() 는 React Compiler 메모이제이션에 갱신이 막혀 useWatch 로 구독한다.
  const previewUrl = useWatch({ control, name: "previewUrl" }) ?? "";
  const hasPreview = previewUrl.length > 0;

  const commitPreview = (value: string) => {
    const parsed = linkUrlSchema.safeParse(value);
    const nextPreviewUrl = parsed.success ? parsed.data : "";
    // 고친 제목은 이전 링크의 것이다 — 다른 주소의 미리보기로 바뀌면 버린다.
    if (nextPreviewUrl !== previewUrl) setValue("customTitle", null);
    setValue("previewUrl", nextPreviewUrl);
  };

  useEffect(
    function checkClipboardHasText() {
      if (isWeb) return;
      // 인계로 들어온 URL 을 클립보드 값으로 덮어쓰지 않도록 붙여넣기 제안 자체를 건너뛴다.
      if (initialUrl) return;
      let active = true;
      Clipboard.hasStringAsync()
        .then((hasString) => {
          if (active) setCanPaste(hasString);
        })
        .catch(console.error);
      return () => {
        active = false;
      };
    },
    [initialUrl],
  );

  const handlePasteUrl = () => {
    Clipboard.getStringAsync()
      .then((text) => {
        if (!text.trim()) return;
        // 링크만 복사했으면 지금처럼 그대로 넣고, 글이 섞였으면 첫 링크만 넣는다.
        const link = normalizeLinkUrl(text).ok
          ? { ok: true as const, url: text }
          : findLinkInText(text);
        if (!link.ok) {
          showSnackbar(
            snackbarPresets.failed(
              link.reason === "not-found"
                ? PASTE_LINK_NOT_FOUND_MESSAGE
                : LINK_URL_ERROR_MESSAGES[link.reason],
            ),
          );
          return;
        }
        setValue("url", link.url, { shouldValidate: true });
        commitPreview(link.url);
      })
      // 에러 처리 정책 미확정 — 붙여넣기는 부가 기능이라 실패 시 로깅만 하고 넘어간다.
      .catch(console.error);
  };

  const urlField = (
    <Controller
      control={control}
      name="url"
      render={({ field }) => (
        <>
          <InputField
            TextInputComponent={UrlInput}
            placeholder="링크 주소를 입력해주세요"
            autoCapitalize="none"
            keyboardType="url"
            value={field.value}
            onChangeText={(text) => {
              field.onChange(text);
              // 한 번에 여러 글자가 들어오면 붙여넣기라 바로 확정한다. 한 글자씩 입력하는 중간의 주소(https://t)도
              // 형식은 올바르므로, 직접 입력한 주소는 blur 에서만 확정한다.
              // 비우면(clear 버튼·전부 삭제) 확정할 URL 이 없다 — blur 를 기다리면 지운 뒤에도 카드가 남는다.
              const isPasted = text.length - field.value.length > 1;
              if (isPasted || text.length === 0) commitPreview(text);
            }}
            onBlur={() => {
              field.onBlur();
              commitPreview(field.value);
            }}
          />
          {canPaste && !field.value && (
            <InputSlot
              accessibilityRole="button"
              onPress={handlePasteUrl}
              className="pl-1"
            >
              <Text variant="label-2-semibold" className="text-action-inverse">
                붙여넣기
              </Text>
            </InputSlot>
          )}
        </>
      )}
    />
  );

  // 입력 중에 프리뷰가 생겨도 입력칸이 다시 만들어져 포커스를 잃지 않게 두 상태를 한 트리로 그린다.
  return (
    <View className="w-full rounded-[20px] bg-opacity-white-10">
      {hasPreview && (
        <View className="px-4 pt-4">
          <Controller
            control={control}
            name="customTitle"
            render={({ field }) => (
              <LinkPreviewCard
                url={previewUrl}
                isBare
                customTitle={field.value}
                onChangeCustomTitle={field.onChange}
                TitleInput={SheetTextInput}
              />
            )}
          />
          <View className="mt-4 h-px w-full bg-opacity-white-10" />
        </View>
      )}
      <View
        className={`flex-row items-center gap-2 ${hasPreview ? "h-13 px-4" : "min-h-13 p-4"}`}
      >
        {urlField}
      </View>
    </View>
  );
}
