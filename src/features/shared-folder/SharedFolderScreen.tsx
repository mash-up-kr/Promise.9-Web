import { ActionButton } from "@promise9/ui/action-button/ActionButton";
import { AsyncBoundary } from "@promise9/ui/async-boundary/AsyncBoundary";
import { pointerEventsStyles } from "@promise9/ui/lib/pointerEvents";
import { Text } from "@promise9/ui/text/Text";
import { getMobileOS } from "@shared/app-install/appInstall.utils";
import {
  type SharedFolderResponse,
  sharedFolderQueries,
} from "@shared/entities/shared-folder/shared-folder.queries";
import type { Link } from "@shared/types/link.types";
import {
  type InfiniteData,
  useQuery,
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import {
  type Href,
  Stack,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from "expo-router";
import {
  type PropsWithChildren,
  useCallback,
  useEffect,
  useState,
} from "react";
import type { ListRenderItemInfo } from "react-native";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { withTracking } from "@/components/analytics/withTracking";
import { GuideModal, GuideSheet } from "@/components/ui/guide-sheet/GuideSheet";
import { Header, useHeaderHeight } from "@/components/ui/header/Header";
import { HeaderBackButton } from "@/components/ui/header/HeaderBackButton";
import { useHeaderAwareScrollHandler } from "@/components/ui/header/useHeaderAwareScrollHandler";
import { Illustration } from "@/components/ui/illustration/Illustration";
import { LinkTile } from "@/components/ui/link-card/LinkTile";
import {
  LINK_GRID_COLUMN_GAP,
  LINK_GRID_ROW_GAP,
} from "@/components/ui/link-card/link-grid.utils";
import { useLinkGridLayout } from "@/components/ui/link-card/useLinkGridLayout";
import {
  useSnackbar,
  useSnackbarBottomInset,
} from "@/components/ui/snackbar/SnackbarProvider";
import { SUPPORT_EMAIL } from "@/constants/app.constants";
import { isWeb } from "@/constants/platform.constants";
import { ROUTES, sharedFolderUrl } from "@/constants/routes.constants";
import {
  sharedFolderAppUrl,
  sharedFolderLoginHref,
} from "@/constants/sharedFolderRoutes.constants";
import {
  getInAppBrowser,
  getMobileInAppBrowser,
} from "@/features/auth/inAppBrowser";
import { useIsMobileWeb } from "@/hooks/useIsMobileWeb";
import { getBottomGap } from "@/lib/bottomGap";
import {
  consumeSharedFolderAutoSave,
  requestSharedFolderAutoSave,
} from "@/lib/sharedFolderAutoSave";
import { openExternalUrl } from "@/utils/openExternalUrl";
import { openUrlInPlace } from "@/utils/openUrlInPlace";
import { SaveSharedFolderDialogs } from "./components/SaveSharedFolderDialogs";
import { SharedFolderEmpty } from "./components/SharedFolderEmpty";
import { SharedFolderSkeleton } from "./components/SharedFolderSkeleton";
import { SharedFolderUnavailable } from "./components/SharedFolderUnavailable";
import { useSaveSharedFolder } from "./hooks/useSaveSharedFolder";

const SCROLL_SCOPE = "shared-folder";

interface SharedLink extends Link {
  url: string;
}

// 모듈 스코프에 둬야 호출마다 같은 참조라 react-query 가 데이터가 그대로일 때 재계산을 건너뛴다.
const selectSharedFolder = ({
  pages,
}: InfiniteData<SharedFolderResponse | null>) => {
  const availablePages = pages.filter((page) => page !== null);
  // 다음 페이지에서 공유가 끝난 것을 알게 돼도 열람 불가로 본다.
  if (availablePages.length < pages.length) return null;

  return {
    folderName: availablePages[0]?.folderName ?? "",
    links: availablePages.flatMap(({ links }) =>
      links.map(
        (link): SharedLink => ({
          linkId: link.linkId,
          url: link.url,
          title: link.title ?? "",
          source: link.source ?? "",
          thumbnailUrl: link.thumbnailUrl,
          savedAt: link.savedAt,
          representativeTag: null,
        }),
      ),
    ),
  };
};

interface SharedFolderScreenProps {
  isSignedIn: boolean;
}

export function SharedFolderScreen({ isSignedIn }: SharedFolderScreenProps) {
  const { token } = useLocalSearchParams<{ token: string }>();
  // 로그인 화면이 남긴 표시는 이 화면이 보일 때 소비한다 — 로그인 화면 뒤에서 미리 그려져도 저장하지 않는다.
  const [autoSaveToken, setAutoSaveToken] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (consumeSharedFolderAutoSave(token)) setAutoSaveToken(token);
    }, [token]),
  );
  const homeHref = isSignedIn ? ROUTES.HOME : getGuestHomeHref(token);

  return (
    <View className="flex-1">
      <AsyncBoundary
        resetKeys={[token]}
        pending={
          <>
            <SharedFolderHeader shareToken={token} homeHref={homeHref} />
            <SharedFolderSkeleton />
          </>
        }
        fallback={({ reset }) => (
          <SharedFolderLoadError homeHref={homeHref} onRetry={reset} />
        )}
      >
        <SharedFolderContent
          shareToken={token}
          homeHref={homeHref}
          isSignedIn={isSignedIn}
          shouldAutoSave={autoSaveToken === token}
          onAutoSaveStart={() => setAutoSaveToken(null)}
        />
      </AsyncBoundary>
    </View>
  );
}

// 홈은 보호 라우트라 로그인 안 된 사람에게는 이동이 무시된다 — 로그인으로 보낸다.
// 모바일 인앱은 로그인 주소가 앱 열기 화면이라, 보던 폴더를 열고 돌아올 수 있게 토큰을 싣는다.
function getGuestHomeHref(shareToken: string): Href {
  return isWeb && getMobileInAppBrowser(navigator.userAgent)
    ? sharedFolderLoginHref(shareToken)
    : ROUTES.LOGIN;
}

interface SharedFolderHeaderProps {
  title?: string;
  shareToken?: string;
  homeHref: Href;
}

function SharedFolderHeader({
  title,
  shareToken,
  homeHref,
}: SharedFolderHeaderProps) {
  return (
    <Stack.Screen
      options={{
        title,
        headerShown: true,
        headerTransparent: true,
        // ArchiveDetailScreen 과 같은 이유 — Android 에서 씬 배경이 칠해지지 않아 흰 배경이 드러난다.
        contentStyle: { backgroundColor: "#1a1a1a" },
        header: () => (
          <Header
            scrollScope={SCROLL_SCOPE}
            left={<HeaderBackButton fallbackHref={homeHref} />}
            title={title}
            right={shareToken && <OpenInAppButton shareToken={shareToken} />}
          />
        ),
      }}
    />
  );
}

function CenteredMessage({ children }: PropsWithChildren) {
  const headerHeight = useHeaderHeight();

  return (
    <View
      className="flex-1 items-center justify-center gap-3 bg-background-base px-5"
      style={{ paddingTop: headerHeight }}
    >
      {children}
    </View>
  );
}

interface SharedFolderLoadErrorProps {
  homeHref: Href;
  onRetry: () => void;
}

function SharedFolderLoadError({
  homeHref,
  onRetry,
}: SharedFolderLoadErrorProps) {
  return (
    <>
      <SharedFolderHeader homeHref={homeHref} />
      <CenteredMessage>
        <Text variant="body-2-normal" className="text-text-alternative">
          링크를 불러오지 못했어요.
        </Text>
        <Pressable accessibilityRole="button" onPress={onRetry}>
          <Text variant="label-1" className="text-old-icon-accent">
            다시 시도
          </Text>
        </Pressable>
      </CenteredMessage>
    </>
  );
}

interface AutoSaveProps {
  /** 로그인하고 돌아온 직후 — 한 번 저장한다(정책 5-④). */
  shouldAutoSave: boolean;
  onAutoSaveStart: () => void;
}

interface SharedFolderContentProps extends AutoSaveProps {
  shareToken: string;
  homeHref: Href;
  isSignedIn: boolean;
}

function SharedFolderContent({
  shareToken,
  homeHref,
  isSignedIn,
  shouldAutoSave,
  onAutoSaveStart,
}: SharedFolderContentProps) {
  const { show } = useSnackbar();
  const scrollHandler = useHeaderAwareScrollHandler(SCROLL_SCOPE);
  const headerHeight = useHeaderHeight();
  const bottomPadding = useSaveFolderCtaHeight();
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useSuspenseInfiniteQuery({
      ...sharedFolderQueries.detail(shareToken),
      select: selectSharedFolder,
    });
  const { columns, tileWidth, onLayout } = useLinkGridLayout({
    horizontalPadding: GRID_HORIZONTAL_PADDING * 2,
  });

  const openLink = async (url: string) => {
    const result = await openExternalUrl(url);
    if (result === "blocked") show({ message: "보안상 열 수 없는 링크예요" });
    if (result === "failed")
      show({ message: "이 링크를 열 수 있는 앱이 없어요" });
  };

  if (data === null) return <SharedFolderUnavailable homeHref={homeHref} />;

  const { folderName, links } = data;
  const header = (
    <SharedFolderHeader
      title={folderName}
      shareToken={shareToken}
      homeHref={homeHref}
    />
  );
  const hasLinks = links.length > 0;
  const saveCta = isSignedIn ? (
    <SaveFolderCta
      shareToken={shareToken}
      hasLinks={hasLinks}
      shouldAutoSave={shouldAutoSave}
      onAutoSaveStart={onAutoSaveStart}
    />
  ) : (
    <GuestSaveFolderCta shareToken={shareToken} hasLinks={hasLinks} />
  );

  if (links.length === 0) {
    return (
      <>
        {header}
        <SharedFolderEmpty>
          <ReportNotice shareToken={shareToken} folderName={folderName} />
        </SharedFolderEmpty>
        {saveCta}
      </>
    );
  }

  return (
    <>
      {header}
      <Animated.FlatList
        // numColumns 는 마운트 뒤 바꿀 수 없어 열 수가 바뀌면 다시 그린다.
        key={columns}
        testID="shared-folder-link-grid"
        className="flex-1 bg-background-base"
        data={links}
        keyExtractor={(link: SharedLink) => String(link.linkId)}
        numColumns={columns}
        onLayout={onLayout}
        renderItem={({ item }: ListRenderItemInfo<SharedLink>) => (
          <LinkTile
            link={item}
            width={tileWidth}
            showMeta={false}
            onPress={() => openLink(item.url)}
          />
        )}
        showsVerticalScrollIndicator={false}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) {
            fetchNextPage();
          }
        }}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          shareToken ? <OpenInAppBanner shareToken={shareToken} /> : null
        }
        ListFooterComponent={
          <>
            {isFetchingNextPage && (
              <ActivityIndicator className="py-4" color="#a0a0a0" />
            )}
            <ReportNotice shareToken={shareToken} folderName={folderName} />
          </>
        }
        columnWrapperStyle={styles.linkGridRow}
        contentContainerStyle={[
          styles.linkGridContent,
          // 마지막 줄에도 줄 간격(marginBottom)이 붙어 그만큼 뺀다.
          {
            paddingTop: headerHeight + GRID_TOP_PADDING,
            paddingBottom: bottomPadding - LINK_GRID_ROW_GAP,
          },
        ]}
      />
      {saveCta}
    </>
  );
}

const CTA_TOP_PADDING = 38;
const CTA_BUTTON_HEIGHT = 48;
const CTA_MIN_BOTTOM_PADDING = 20;
// 시안 Bottom CTA dim — 콘텐츠가 배경색으로 페이드한다(ArchiveDetailScreen 선택 바와 같은 값).
const CTA_GRADIENT = ["rgba(14, 14, 19, 0)", "rgb(14, 14, 19)"] as const;

function useSaveFolderCtaBottomPadding() {
  const { bottom } = useSafeAreaInsets();
  return getBottomGap(bottom, CTA_MIN_BOTTOM_PADDING);
}

function useSaveFolderCtaHeight() {
  return CTA_TOP_PADDING + CTA_BUTTON_HEIGHT + useSaveFolderCtaBottomPadding();
}

interface SaveFolderCtaProps {
  shareToken: string;
  hasLinks: boolean;
}

function CtaContainer({ children }: PropsWithChildren) {
  const paddingBottom = useSaveFolderCtaBottomPadding();
  useSnackbarBottomInset(CTA_BUTTON_HEIGHT + paddingBottom);
  return (
    <View
      style={[
        pointerEventsStyles.boxNone,
        { paddingTop: CTA_TOP_PADDING, paddingBottom },
      ]}
      className="absolute right-0 bottom-0 left-0 px-5"
    >
      <LinearGradient
        colors={CTA_GRADIENT}
        style={[StyleSheet.absoluteFill, pointerEventsStyles.none]}
      />
      {children}
    </View>
  );
}

// 시안 shared-folder / owner · empty — 본인이면 [내 폴더에서 보기], 링크가 없으면 비활성.
function SaveFolderCta({
  shareToken,
  hasLinks,
  shouldAutoSave,
  onAutoSaveStart,
}: SaveFolderCtaProps & AutoSaveProps) {
  const { save, isPending, ...dialogs } = useSaveSharedFolder();
  // 빈 폴더면 저장 없이 표시만 끝낸다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: 표시가 켜질 때만 판단한다
  useEffect(() => {
    if (!shouldAutoSave) return;
    onAutoSaveStart();
    if (hasLinks) save(shareToken, { isAfterLogin: true });
  }, [shouldAutoSave]);
  // 첫 조회가 실패했어도 저장 시도로 다시 읽히면 경계를 풀어 본인 버튼으로 바꾼다.
  const { dataUpdatedAt } = useQuery({
    ...sharedFolderQueries.saveStatus(shareToken),
    enabled: false,
  });
  const onPress = () => save(shareToken);
  const saveButton = (
    <ActionButton disabled={isPending || !hasLinks} onPress={onPress}>
      폴더 저장하기
    </ActionButton>
  );

  return (
    <CtaContainer>
      {/* save-status 를 못 읽어도 저장은 누를 때 다시 조회하므로 버튼은 그대로 둔다. */}
      <AsyncBoundary
        resetKeys={[shareToken, dataUpdatedAt]}
        pending={<ActionButton disabled>폴더 저장하기</ActionButton>}
        fallback={saveButton}
      >
        <SaveStatusButton
          shareToken={shareToken}
          isPending={isPending}
          onPress={onPress}
        >
          {saveButton}
        </SaveStatusButton>
      </AsyncBoundary>
      <SaveSharedFolderDialogs {...dialogs} />
    </CtaContainer>
  );
}

// 정책 2-②: 앱은 바로 로그인, 웹은 안내(모바일 시트 · 데스크톱 가운데 모달) 뒤 로그인.
// 카카오톡·인스타그램 모바일 인앱은 로그인 주소가 앱 열기 화면이라 안내 없이 보내고, 저장은 앱에서 하므로 자동 저장을 요청하지 않는다.
function GuestSaveFolderCta({ shareToken, hasLinks }: SaveFolderCtaProps) {
  const router = useRouter();
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const goLogin = () => {
    setIsGuideOpen(false);
    requestSharedFolderAutoSave(shareToken);
    router.push(sharedFolderLoginHref(shareToken));
  };
  const onPress = () => {
    if (!isWeb) return goLogin();
    if (getMobileInAppBrowser(navigator.userAgent)) {
      return router.push(sharedFolderLoginHref(shareToken));
    }
    setIsGuideOpen(true);
  };

  // 시트·모달은 화면 전체를 기준으로 떠야 해서 CTA 띠 밖에 둔다.
  return (
    <>
      <CtaContainer>
        <ActionButton disabled={!hasLinks} onPress={onPress}>
          폴더 저장하기
        </ActionButton>
      </CtaContainer>
      {isGuideOpen && (
        <GuestSaveGuide
          onClose={() => setIsGuideOpen(false)}
          onLogin={goLogin}
          onDownload={() => {
            setIsGuideOpen(false);
            router.push(APP_DOWNLOAD_HREF);
          }}
        />
      )}
    </>
  );
}

// 스토어로 보내는 웹 설치 주소(/app) — 기기 판별과 스토어 이동은 그 화면이 맡는다.
const APP_DOWNLOAD_HREF = "/app";

interface GuestSaveGuideProps {
  onClose: () => void;
  onLogin: () => void;
  onDownload: () => void;
}

// 시안 shared-folder / sheet / app-guide-guest · desktop / login-guide-modal.
function GuestSaveGuide({ onClose, onLogin, onDownload }: GuestSaveGuideProps) {
  const isMobileWeb = useIsMobileWeb();
  const content = {
    onClose,
    illustration: <Illustration name="save-guide-folder" size={160} />,
    title: "공유받은 폴더를 앱에서 확인해 보세요",
    description: "앱에서 더 편하게 확인해 보세요.",
  };

  if (!isMobileWeb) {
    return (
      <GuideModal {...content}>
        <ActionButton variant="assistive" onPress={onLogin}>
          로그인
        </ActionButton>
      </GuideModal>
    );
  }

  return (
    <GuideSheet {...content}>
      <ActionButton onPress={onDownload}>앱 다운로드</ActionButton>
      <ActionButton variant="assistive" onPress={onLogin}>
        로그인
      </ActionButton>
    </GuideSheet>
  );
}

interface OpenInAppButtonProps {
  shareToken: string;
}

const TrackedActionButton = withTracking(ActionButton);

// 카카오톡·인스타 인앱은 유니버설 링크를 앱으로 넘기지 않아, 탭으로 여는 버튼을 눈에 띄게 둔다.
function getIosInAppBrowser() {
  if (!isWeb || getMobileOS(navigator.userAgent) !== "ios") return null;
  return getInAppBrowser(navigator.userAgent);
}

function OpenInAppBanner({ shareToken }: OpenInAppButtonProps) {
  const inApp = getIosInAppBrowser();
  if (!inApp) return null;

  return (
    <View className="mb-4 flex-row items-center justify-between gap-3 rounded-2xl bg-background-list px-4 py-3">
      <Text variant="body-2-normal" className="shrink text-text-normal">
        앱에서 열면 더 편하게 볼 수 있어요
      </Text>
      <TrackedActionButton
        size="small"
        tracking={{
          label: "shared_folder.open_app",
          custom_data: { in_app: inApp },
        }}
        onPress={() => openUrlInPlace(sharedFolderAppUrl(shareToken))}
      >
        앱 열기
      </TrackedActionButton>
    </View>
  );
}

// iOS 웹만: 설치된 앱으로 같은 공유 폴더를 연다. 앱이 없으면 사파리가 주소 오류를 띄운다. 인앱은 목록 위 안내가 맡는다.
function OpenInAppButton({ shareToken }: OpenInAppButtonProps) {
  if (!isWeb || getMobileOS(navigator.userAgent) !== "ios") return null;
  if (getIosInAppBrowser()) return null;

  return (
    <ActionButton
      size="small"
      variant="assistive"
      onPress={() => openUrlInPlace(sharedFolderAppUrl(shareToken))}
    >
      앱 열기
    </ActionButton>
  );
}

interface SaveStatusButtonProps extends PropsWithChildren {
  shareToken: string;
  isPending: boolean;
  onPress: () => void;
}

function SaveStatusButton({
  shareToken,
  isPending,
  onPress,
  children,
}: SaveStatusButtonProps) {
  const { data } = useSuspenseQuery(sharedFolderQueries.saveStatus(shareToken));
  if (!data.isOwner) return children;

  return (
    <ActionButton disabled={isPending} onPress={onPress}>
      내 폴더에서 보기
    </ActionButton>
  );
}

interface ReportNoticeProps {
  shareToken: string;
  folderName: string;
}

// 공유 링크는 브라우저에서 열려(앱은 이 주소를 직접 열지 않는다) 웹에만 둔다.
function ReportNotice({ shareToken, folderName }: ReportNoticeProps) {
  if (!isWeb) return null;

  const body = `공유 링크: ${sharedFolderUrl(shareToken)}\n폴더 이름: ${folderName}\n신고 사유: `;
  const mailto = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("공유 폴더 신고")}&body=${encodeURIComponent(body)}`;

  return (
    <View className="items-center gap-1 pt-8">
      <Text variant="body-2-normal" className="text-text-alternative">
        부적절한 콘텐츠가 있다면 알려 주세요
      </Text>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="신고 메일 보내기"
        onPress={() => Linking.openURL(mailto)}
      >
        <Text
          variant="body-2-normal"
          className="text-text-alternative underline"
        >
          {SUPPORT_EMAIL}
        </Text>
      </Pressable>
    </View>
  );
}

const GRID_HORIZONTAL_PADDING = 20;
const GRID_TOP_PADDING = 8;

const styles = StyleSheet.create({
  linkGridRow: {
    gap: LINK_GRID_COLUMN_GAP,
    marginBottom: LINK_GRID_ROW_GAP,
  },
  linkGridContent: {
    paddingHorizontal: GRID_HORIZONTAL_PADDING,
  },
});
