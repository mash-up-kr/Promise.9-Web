import { zodResolver } from "@hookform/resolvers/zod";
import { AsyncBoundary } from "@promise9/ui/async-boundary/AsyncBoundary";
import { Spinner } from "@promise9/ui/spinner/Spinner";
import { Text } from "@promise9/ui/text/Text";
import {
  linkQueries,
  useDeleteLinkMutation,
  useUpdateLinkMutation,
} from "@shared/entities/link/link.queries";
import {
  getDisplayTitle,
  isOpenableLinkUrl,
  isWebUrl,
  normalizeLinkUrl,
} from "@shared/link/link.utils";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  type NativeStackNavigationProp,
  Stack,
  useFocusEffect,
  useLocalSearchParams,
  useNavigation,
  usePathname,
  useRouter,
} from "expo-router";
import {
  type ParamListBase,
  usePreventRemove,
} from "expo-router/react-navigation";
import { Star } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Controller,
  type ControllerRenderProps,
  useForm,
} from "react-hook-form";
import type { TextInput } from "react-native";
import { View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AlertDialog,
  AlertDialogButton,
} from "@/components/ui/alert-dialog/AlertDialog";
import { HEADER_BAR_HEIGHT, Header } from "@/components/ui/header/Header";
import { HeaderBackButton } from "@/components/ui/header/HeaderBackButton";
import { IconButton } from "@/components/ui/icon-button/IconButton";
import { useSnackbar } from "@/components/ui/snackbar/SnackbarProvider";
import { snackbarPresets } from "@/components/ui/snackbar/snackbar.presets";
import { isIOS, isWeb } from "@/constants/platform.constants";
import {
  archiveDetailHref,
  moveLinksHref,
  ROUTES,
} from "@/constants/routes.constants";
import {
  checkReminderDelivery,
  REMINDER_UNDELIVERABLE_MESSAGE,
} from "@/features/reminder-prompt/reminderDeliveryWarning";
import { requestReminderPrompt } from "@/features/reminder-prompt/useReminderPromptGate";
import { useScreenBottomPadding } from "@/hooks/useScreenBottomPadding";
import { formatCalendarDate } from "@/utils/format";
import { openExternalUrl } from "@/utils/openExternalUrl";
import { COPY_FAILED_MESSAGE, shareUrl } from "@/utils/share";

import { AiSummarySection } from "./components/AiSummarySection";
import { FolderBadge } from "./components/FolderBadge";
import { LinkDetailTitle } from "./components/LinkDetailTitle";
import { LinkPopover } from "./components/LinkPopover";
import { LinkThumbnail } from "./components/LinkThumbnail";
import { MemoField } from "./components/MemoField";
import { RelatedLinksList } from "./components/RelatedLinksList";
import { ReminderSection } from "./components/ReminderSection";
import { TitleEditHelpBubble } from "./components/TitleEditHelpBubble";
import { useLinkTitleEdit } from "./hooks/useLinkTitleEdit";
import { useTitleEditHelp } from "./hooks/useTitleEditHelp";
import { type LinkDetailForm, linkDetailFormSchema } from "./link.contracts";
import { getDetailRefetchInterval } from "./link.utils";
import {
  fromReminderAtIso,
  isPastReminder,
  type ReminderValue,
  toReminderAtIso,
} from "./reminder.utils";

// 앱 링크 주소는 2,048자까지 길 수 있다 — 제목·확인 창에서 주소를 보여줄 땐 줄 수를 제한한다(스킴·앞부분은 보인다).
const URL_MAX_LINES = 3;
// 키보드와 입력 중인 줄 사이 여백.
const KEYBOARD_GAP = 16;
// 더보기 메뉴(Modal)가 사라지는 애니메이션(웹 250ms)과 그 뒤 포커스 복원까지 기다리는 시간.
const MENU_CLOSE_MS = 350;
// iOS 에서 묻는 창(Modal)이 사라지는 애니메이션이 끝날 때까지 기다리는 시간.
const ALERT_DISMISS_MS = 400;

// 로딩·에러 상태에도 뒤로가기는 유지한다(즐겨찾기·더보기는 데이터가 있어야 해 콘텐츠 상태에서만).
function LinkDetailBackHeader() {
  return (
    <Stack.Screen
      options={{
        headerTransparent: true,
        header: () => <Header left={<HeaderBackButton />} />,
      }}
    />
  );
}

// 로딩 — 화면 가운데 스피너.
function LinkDetailPending() {
  return (
    <View className="flex-1 items-center justify-center bg-background-base">
      <LinkDetailBackHeader />
      <Spinner size="medium" tone="on-dark" />
    </View>
  );
}

// 에러 — 재시도.
function LinkDetailError({ onRetry }: { onRetry: () => void }) {
  return (
    <View className="flex-1 items-center justify-center gap-3 bg-background-base px-5">
      <LinkDetailBackHeader />
      <Text variant="body-2-reading" className="text-text-alternative">
        링크를 불러오지 못했어요.
      </Text>
      <Text
        accessibilityRole="button"
        onPress={onRetry}
        variant="label-1"
        className="text-old-icon-accent"
      >
        다시 시도
      </Text>
    </View>
  );
}

export function LinkDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <AsyncBoundary
      pending={<LinkDetailPending />}
      fallback={({ reset }) => <LinkDetailError onRetry={reset} />}
    >
      <LinkDetailContent key={id} id={id} />
    </AsyncBoundary>
  );
}

function LinkDetailContent({ id }: { id: string }) {
  const insets = useSafeAreaInsets();
  const bottomPadding = useScreenBottomPadding();
  const headerHeight = insets.top + HEADER_BAR_HEIGHT;
  // 저장 직후엔 제목·요약이 비어 온다 — 처리 중인 동안만 다시 조회하고, 확정되면 멈춘다.
  const { data: linkDetail } = useSuspenseQuery({
    ...linkQueries.detail(id),
    refetchInterval: (query) => getDetailRefetchInterval(query.state.data),
  });
  // 앱 전용 링크는 서버가 제목을 만들지 못하고 출처도 스킴 뒤 첫 조각("place")이라 오해를 부른다 —
  // 주소 자체를 제목으로 보여주고 출처는 숨긴다.
  const isWebLink = isWebUrl(linkDetail.url);
  const isUrlTitle = !isWebLink && linkDetail.title.trim() === "";
  const displaySource = isWebLink ? linkDetail.source : "";

  const router = useRouter();
  const navigation = useNavigation<NativeStackNavigationProp<ParamListBase>>();
  const pathname = usePathname();
  const { show } = useSnackbar();
  const { mutateAsync: deleteLink } = useDeleteLinkMutation();
  const { mutate: updateLink, mutateAsync: updateLinkAsync } =
    useUpdateLinkMutation();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isLinkConfirmOpen, setIsLinkConfirmOpen] = useState(false);

  const titleEdit = useLinkTitleEdit(linkDetail);
  const titleHelp = useTitleEditHelp();
  const titleInputRef = useRef<TextInput>(null);
  // 고치던 제목을 어떻게 할지 묻는 동안 미뤄 둔 다음 동작(막은 화면 이동 등). null 이면 묻고 있지 않다.
  const [continueAfterTitleConfirm, setContinueAfterTitleConfirm] = useState<
    (() => void) | null
  >(null);
  const confirmUnsavedTitle = (continueAfter: () => void) =>
    setContinueAfterTitleConfirm(() => continueAfter);
  // iOS 스와이프 뒤로는 화면을 떼어 냈다가 되붙인다 — 그때 생긴 입력칸 blur 가 '막았다'는 알림보다 먼저 와서, 묻기도 전에 저장해 버린다.
  // 화면이 닫히기 시작한 뒤의 blur 는 끝내기로 보지 않는다.
  const isScreenClosingRef = useRef(false);
  useEffect(
    () =>
      navigation.addListener("transitionStart", ({ data }) => {
        isScreenClosingRef.current = data.closing;
      }),
    [navigation],
  );

  const resolveTitleConfirm = (resolveTitle: () => void) => {
    isScreenClosingRef.current = false;
    setContinueAfterTitleConfirm(null);
    resolveTitle();
    continueAfterTitleConfirm?.();
  };
  const continueTitleEditing = () => {
    isScreenClosingRef.current = false;
    setContinueAfterTitleConfirm(null);
    // iOS 스와이프 뒤로는 입력칸의 포커스를 풀어 놓는다. 묻는 창(Modal)이 사라지는 중에 잡은 포커스는 다시 풀려 blur(=저장)가 되므로, 사라진 뒤에 잡는다.
    // ponytail: 시간으로 기다린다. AlertDialog 가 닫힘이 끝난 시점을 알려 주면 그때로 바꾼다.
    if (isIOS) {
      setTimeout(() => titleInputRef.current?.focus(), ALERT_DISMISS_MS);
    } else {
      titleInputRef.current?.focus();
    }
    // 브라우저 '뒤로'는 주소를 먼저 바꾼 뒤에 막힌다 — 머물기로 했으니 주소를 이 화면으로 되돌린다.
    // ponytail: '뒤로'만 되돌린다. 브라우저 '앞으로'로 떠나려던 경우는 주소가 어긋난 채 남는다.
    if (isWeb && window.location.pathname !== pathname)
      window.history.forward();
  };

  // 제목은 메모와 달리 떠날 때 자동 저장하지 않고 묻는다 — 화면이 스택에서 빠지는 이동(뒤로 · 교체)만 막는다.
  usePreventRemove(titleEdit.isDirty, ({ data }) =>
    confirmUnsavedTitle(() => navigation.dispatch(data.action)),
  );

  const handleEditTitle = () => {
    const startEditing = () => {
      titleHelp.dismiss();
      titleEdit.start();
      titleInputRef.current?.focus();
    };
    // 더보기 메뉴(Modal)가 다 사라진 뒤에 시작한다 — 웹은 그 전에 연 입력칸의 포커스를 메뉴가 되가져가 곧바로 닫히고, iOS 는 키보드에 맞춘 스크롤이 일어나지 않는다(기기 확인).
    // ponytail: 시간으로 기다린다. 공용 Popover 가 닫힘이 끝난 시점을 알려 주면 그때로 바꾼다.
    setTimeout(startEditing, MENU_CLOSE_MS);
  };
  const handleTitleFinish = () => {
    // 묻는 창이 뜨거나 화면이 닫히면서 생긴 blur 는 끝내기로 보지 않는다.
    if (continueAfterTitleConfirm || isScreenClosingRef.current) return;
    titleEdit.finish();
  };

  // 별은 낙관적으로 먼저 뒤집고, PATCH 가 실패하면 원복 + 스낵바로 알린다
  // (성공 시에만 refetch 되므로, 실패를 삼키면 서버와 어긋난 별이 그대로 남는다).
  const handleToggleFavorite = (
    field: ControllerRenderProps<LinkDetailForm, "isFavorite">,
  ) => {
    const next = !field.value;
    field.onChange(next);
    updateLink(
      { linkId: linkDetail.linkId, isFavorite: next },
      {
        onError: () => {
          field.onChange(!next);
          show({ message: "즐겨찾기를 변경하지 못했어요. 다시 시도해주세요." });
        },
      },
    );
  };

  // Android 뒤로가기는 키보드만 닫고 입력칸의 blur 없이 화면을 제거할 수 있다.
  // 폼이 해제된 뒤에도 마지막 입력을 저장할 수 있게 편집한 값만 보관한다.
  const draftMemo = useRef<{ value: string; queued: boolean } | null>(null);
  const savedMemo = useRef(linkDetail.memo ?? "");
  const memoQueue = useRef(Promise.resolve());
  // 메모 저장이 즐겨찾기·리마인드의 호출별 onError를 해제하지 않도록 분리한다.
  const { mutateAsync: updateMemo } = useUpdateLinkMutation();
  useEffect(() => {
    savedMemo.current = linkDetail.memo ?? "";
  }, [linkDetail.memo]);

  const saveMemo = useCallback(() => {
    const draft = draftMemo.current;
    if (!draft || draft.queued) return;
    draft.queued = true;

    // blur와 화면 이탈이 겹쳐도 한 번만 보내고, 이전 PATCH가 끝난 뒤 최신 값과 비교한다.
    memoQueue.current = memoQueue.current.then(async () => {
      if (draftMemo.current !== draft) return;
      try {
        if (draft.value !== savedMemo.current) {
          await updateMemo({ linkId: linkDetail.linkId, memo: draft.value });
          savedMemo.current = draft.value;
        }
        if (draftMemo.current === draft) draftMemo.current = null;
      } catch {
        if (draftMemo.current !== draft) return;
        draft.queued = false;
        show({ message: "메모를 저장하지 못했어요. 다시 시도해주세요." });
      }
    });
  }, [linkDetail.linkId, show, updateMemo]);

  useFocusEffect(useCallback(() => saveMemo, [saveMemo]));

  // 리마인드는 별처럼 낙관적으로 먼저 반영하고, PATCH 가 실패하면 이전 값으로 원복 + 스낵바.
  // 날짜 최소값이 내일이라 과거 선택은 정상 경로에선 생기지 않지만, 서버가 미래만 허용하므로
  // 방어적으로 막고 저장을 보내지 않는다.
  const handleReminderChange = (
    field: ControllerRenderProps<LinkDetailForm, "reminder">,
    next: ReminderValue | null,
  ) => {
    if (next && isPastReminder(next)) {
      show({
        message: "선택한 시간이 이미 지났어요. 날짜나 시간을 변경해 주세요",
      });
      return;
    }
    const prev = field.value;
    const isNewlySet = prev == null && next != null;
    field.onChange(next);
    // 호출별 onSuccess 는 화면을 떠나거나 다음 수정이 이어지면 버려져서, 안내 요청은 결과 promise 에 잇는다.
    updateLinkAsync(
      {
        linkId: linkDetail.linkId,
        reminderAt: next ? toReminderAtIso(next) : null,
      },
      {
        onError: () => {
          field.onChange(prev);
          show({ message: "리마인드를 변경하지 못했어요. 다시 시도해주세요." });
        },
      },
    )
      .then(async () => {
        if (!isNewlySet) return;
        requestReminderPrompt();
        if ((await checkReminderDelivery()) === "undeliverable") {
          show(
            snackbarPresets.notificationsOff(
              REMINDER_UNDELIVERABLE_MESSAGE,
              () => router.push(ROUTES.SETTINGS),
            ),
          );
        }
      })
      .catch((error) => console.error("[reminder] 리마인드 저장 실패", error));
  };

  // 미분류 "폴더선택" → 폴더 선택 시트(타이틀 "폴더 선택")
  const handleSelectFolder = () => {
    router.push(moveLinksHref([linkDetail.linkId], undefined, "폴더 선택"));
  };

  // 지정 폴더 칩 탭 → 해당 폴더 상세로 이동
  const handleOpenFolder = () => {
    if (linkDetail.folder) {
      router.push(
        archiveDetailHref(
          String(linkDetail.folder.folderId),
          linkDetail.folder.folderName,
        ),
      );
    }
  };

  const handleMove = () => {
    router.push(
      moveLinksHref(
        [linkDetail.linkId],
        linkDetail.folder ? String(linkDetail.folder.folderId) : undefined,
      ),
    );
  };

  const handleShare = async () => {
    const result = await shareUrl(linkDetail.url);
    if (result === "copied") show({ message: "링크가 복사됐어요" });
    if (result === "copy-failed") show({ message: COPY_FAILED_MESSAGE });
  };

  const openOriginal = async () => {
    setIsLinkConfirmOpen(false);
    if ((await openExternalUrl(linkDetail.url)) === "failed") {
      show({ message: "이 링크를 열 수 있는 앱이 없어요" });
    }
  };

  // 우하단 ↗ 버튼이 잘 안 보인다는 피드백 — 출처 도메인 탭도 원문 이동 경로로 연다.
  // 앱 전용 링크는 다른 앱을 바로 실행하고, 지금 저장 규칙에 어긋나는 웹 주소(예전에 저장된 것)는 보이는 것과
  // 다른 곳이 열릴 수 있어 한 번 묻는다. 위험한 링크는 묻지 않고 막는다.
  const handleOpenOriginal = async () => {
    if (!isOpenableLinkUrl(linkDetail.url)) {
      show({ message: "보안상 열 수 없는 링크예요" });
      return;
    }
    if (!isWebLink || !normalizeLinkUrl(linkDetail.url).ok) {
      setIsLinkConfirmOpen(true);
      return;
    }
    await openOriginal();
  };

  const handleDeleteConfirm = async () => {
    setIsDeleteOpen(false);
    try {
      await deleteLink(linkDetail.linkId);
      draftMemo.current = null;
      // 공유 익스텐션 딥링크로 바로 들어오면 돌아갈 화면이 없다 — 홈으로 대체 이동한다.
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace(ROUTES.HOME);
      }
    } catch {
      show({ message: "링크를 삭제하지 못했어요. 다시 시도해주세요." });
    }
  };

  // 이 화면은 링크 하나를 편집하는 단일 폼이다. 서버로 나가는 값(폴더·메모·즐겨찾기)만
  // 폼이 소유한다. `values` 로 서버 데이터를 싣어, 저장 후 refetch·폴더 이동 시 폼이 최신값을 따른다.
  const { control, setValue } = useForm<LinkDetailForm>({
    resolver: zodResolver(linkDetailFormSchema),
    values: {
      folder: linkDetail.folder,
      memo: linkDetail.memo ?? "",
      isFavorite: linkDetail.isFavorite,
      reminder: linkDetail.reminderAt
        ? fromReminderAtIso(linkDetail.reminderAt)
        : null,
    },
  });

  // 앞선 저장의 refetch가 폼을 초기화해도 이후 입력은 유지한다.
  useEffect(() => {
    const draft = draftMemo.current;
    if (draft && draft.value !== (linkDetail.memo ?? "")) {
      setValue("memo", draft.value);
    }
  }, [linkDetail, setValue]);

  // 제목 수정 도움말은 화면 어디를 눌러도 닫힌다 — 누른 곳의 동작(제목을 누르면 수정)은 그대로 이어진다.
  // 헤더는 내비게이터가 화면 밖에 그려 본문과 따로 단다.
  const dismissTitleHelpOnTouch = titleHelp.isVisible
    ? () => {
        titleHelp.dismiss();
        return false;
      }
    : undefined;

  return (
    <>
      <Stack.Screen
        options={{
          headerTransparent: true,
          header: () => (
            <View onStartShouldSetResponderCapture={dismissTitleHelpOnTouch}>
              <Header
                left={<HeaderBackButton />}
                right={
                  <>
                    <Controller
                      control={control}
                      name="isFavorite"
                      render={({ field }) => (
                        <IconButton
                          iconNode={Star}
                          accessibilityLabel="즐겨찾기"
                          accessibilityState={{ selected: field.value }}
                          // react-native-web 은 accessibilityState 를 aria 속성으로 내보내지 않는다.
                          aria-pressed={field.value}
                          // 켜짐은 채운 별로 구분한다. 색은 IconButton 의 icon-strong 을 따른다.
                          iconFill={field.value ? "currentColor" : "none"}
                          onPress={() => handleToggleFavorite(field)}
                        />
                      )}
                    />
                    <LinkPopover
                      onEditTitle={handleEditTitle}
                      onMove={handleMove}
                      onShare={handleShare}
                      onDelete={() => {
                        // 삭제 뒤의 이동이 제목을 묻는 창에 막히지 않게, 다른 곳을 누른 것처럼 고치던 제목부터 끝낸다.
                        titleEdit.finish();
                        setIsDeleteOpen(true);
                      }}
                    />
                  </>
                }
              />
            </View>
          ),
        }}
      />
      {/* 배경은 다른 화면과 동일한 기본 배경 — 이미지 블러·대표색 추출 없음(Figma 정책 106:12076). */}
      <View
        className="flex-1 bg-background-base"
        onStartShouldSetResponderCapture={dismissTitleHelpOnTouch}
      >
        <KeyboardAwareScrollView
          testID="link-detail-scroll"
          // 서드파티 컴포넌트라 className 이 적용된다는 보장이 없어 style 로 준다.
          style={{ flex: 1 }}
          // 제목·메모를 고칠 때 입력칸이 키보드 위에 보이도록 스크롤한다.
          bottomOffset={KEYBOARD_GAP}
          // react-native-css 는 contentContainerClassName 을 contentContainerStyle 과 합치지 않는다 — 한곳에 둔다.
          contentContainerStyle={{
            paddingTop: headerHeight + 16,
            gap: 24,
            paddingBottom: bottomPadding,
          }}
          showsVerticalScrollIndicator={false}
          // ponytail: 끌어서 스크롤할 때만 닫는다. 웹 마우스 휠 스크롤로는 닫히지 않는다(누르면 닫힌다).
          onScrollBeginDrag={
            titleHelp.isVisible ? titleHelp.dismiss : undefined
          }
        >
          <View className="px-5">
            {/* 서버는 현재 대표 이미지를 단수(thumbnailUrl)로 준다 — 배열로 매핑해
                단수·복수·없음을 모두 커버한다. 서버가 배열을 주면 그대로 넘긴다. */}
            <LinkThumbnail
              imageUrls={
                linkDetail.thumbnailUrl ? [linkDetail.thumbnailUrl] : []
              }
              onOpenOriginal={handleOpenOriginal}
            />
          </View>

          <View className="gap-2 px-5">
            {/* 시안 1343:16852: 폴더 칩과 제목 사이는 12 — 제목·출처 줄 사이(8)보다 4 넓다. */}
            <View className="mb-1">
              <Controller
                control={control}
                name="folder"
                render={({ field }) => (
                  <FolderBadge
                    folder={field.value}
                    folderColor={linkDetail.folderColor}
                    onSelectFolder={handleSelectFolder}
                    onOpenFolder={handleOpenFolder}
                  />
                )}
              />
            </View>
            <View>
              <LinkDetailTitle
                title={
                  titleEdit.customTitle ??
                  (isUrlTitle ? linkDetail.url : getDisplayTitle(linkDetail))
                }
                numberOfLines={
                  titleEdit.customTitle === null && isUrlTitle
                    ? URL_MAX_LINES
                    : undefined
                }
                draft={titleEdit.draft}
                placeholder={titleEdit.placeholder}
                inputRef={titleInputRef}
                onStart={() => {
                  titleHelp.dismiss();
                  titleEdit.start();
                }}
                onChangeDraft={titleEdit.change}
                onFinish={handleTitleFinish}
                onCancel={() => {
                  if (titleEdit.isDirty) confirmUnsavedTitle(() => {});
                  else titleEdit.discard();
                }}
              />
              {titleHelp.isVisible && (
                <TitleEditHelpBubble onClose={titleHelp.dismiss} />
              )}
            </View>
            <Text variant="caption-1" className="text-opacity-white-70">
              {displaySource ? (
                <>
                  <Text
                    accessibilityRole="link"
                    onPress={handleOpenOriginal}
                    variant="caption-1"
                    className="text-opacity-white-70 underline"
                  >
                    {displaySource}
                  </Text>
                  <Text variant="caption-1" className="text-opacity-white-40">
                    {" · "}
                  </Text>
                </>
              ) : null}
              {`${formatCalendarDate(linkDetail.savedAt)} 저장`}
            </Text>
          </View>

          <AiSummarySection
            status={linkDetail.processingStatus}
            summary={linkDetail.aiSummary}
            hasTitle={
              titleEdit.customTitle !== null || linkDetail.title.trim() !== ""
            }
            savedAt={linkDetail.savedAt}
          />

          <View className="px-5">
            <Controller
              control={control}
              name="memo"
              render={({ field }) => (
                <MemoField
                  memo={field.value}
                  onChangeMemo={(memo) => {
                    draftMemo.current = { value: memo, queued: false };
                    field.onChange(memo);
                  }}
                  onBlur={saveMemo}
                />
              )}
            />
          </View>

          <View className="px-5">
            <Controller
              control={control}
              name="reminder"
              render={({ field }) => (
                <ReminderSection
                  value={field.value}
                  onChange={(next) => handleReminderChange(field, next)}
                />
              )}
            />
          </View>

          <View className="mt-6">
            <RelatedLinksList items={linkDetail.relatedLinks} />
          </View>
        </KeyboardAwareScrollView>
      </View>
      <AlertDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        title="링크를 삭제할까요?"
        description="최근 삭제된 링크에 30일 동안 보관돼요."
        actions={
          <>
            <AlertDialogButton
              label="취소"
              variant="secondary"
              onPress={() => setIsDeleteOpen(false)}
            />
            <AlertDialogButton
              label="삭제"
              variant="destructive"
              onPress={handleDeleteConfirm}
            />
          </>
        }
      />
      <AlertDialog
        isOpen={continueAfterTitleConfirm !== null}
        onClose={continueTitleEditing}
        title="바꾼 제목을 저장할까요?"
        description="저장하지 않으면 바꾼 내용이 사라져요."
        actionsLayout="column"
        actions={
          <>
            <AlertDialogButton
              label="저장"
              variant="primary"
              onPress={() => resolveTitleConfirm(titleEdit.finish)}
            />
            <AlertDialogButton
              label="저장하지 않음"
              variant="secondary"
              onPress={() => resolveTitleConfirm(titleEdit.discard)}
            />
            <AlertDialogButton
              label="계속 수정"
              variant="secondary"
              onPress={continueTitleEditing}
            />
          </>
        }
      />
      <OpenLinkConfirmDialog
        title={isWebLink ? "주소를 확인하고 열어주세요" : "다른 앱에서 열까요?"}
        url={linkDetail.url}
        host={isWebLink ? parseUrlHost(linkDetail.url) : undefined}
        isOpen={isLinkConfirmOpen}
        onClose={() => setIsLinkConfirmOpen(false)}
        onConfirm={openOriginal}
      />
    </>
  );
}

interface OpenLinkConfirmDialogProps {
  title: string;
  url: string;
  /** 웹 링크가 실제로 여는 호스트 — 주소 앞에 따로 보여준다. */
  host?: string;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

// 무엇이 열릴지는 주소로만 알 수 있어 설명 자리에 주소를 그대로 보여준다. 웹 주소는 보이는 것과
// 실제로 열리는 곳이 다를 수 있어("https:///toss.tech@evil.com" → evil.com) 호스트를 앞에 둔다.
function OpenLinkConfirmDialog({
  title,
  url,
  host,
  isOpen,
  onClose,
  onConfirm,
}: OpenLinkConfirmDialogProps) {
  return (
    <AlertDialog
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      description={host ? `열리는 곳: ${host}\n${url}` : url}
      descriptionNumberOfLines={host ? URL_MAX_LINES + 1 : URL_MAX_LINES}
      actions={
        <>
          <AlertDialogButton
            label="취소"
            variant="secondary"
            onPress={onClose}
          />
          <AlertDialogButton
            label="열기"
            variant="primary"
            onPress={onConfirm}
          />
        </>
      }
    />
  );
}

function parseUrlHost(url: string): string | undefined {
  try {
    return new URL(url).host || undefined;
  } catch {
    // 파싱할 수 없는 주소는 호스트 없이 주소만 보여준다.
    return undefined;
  }
}
