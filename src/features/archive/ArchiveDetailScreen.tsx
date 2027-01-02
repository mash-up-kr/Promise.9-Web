import { ActionButton } from "@promise9/ui/action-button/ActionButton";
import { AsyncBoundary } from "@promise9/ui/async-boundary/AsyncBoundary";
import { pointerEventsStyles } from "@promise9/ui/lib/pointerEvents";
import { Text } from "@promise9/ui/text/Text";
import {
  linkQueries,
  useDeleteLinkMutation,
  useRestoreLinkMutation,
} from "@shared/entities/link/link.queries";
import type { Link } from "@shared/types/link.types";
import {
  useQueryClient,
  useSuspenseInfiniteQuery,
} from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Check, Search } from "lucide-react-native";
import { useEffect, useState } from "react";
import type { ListRenderItemInfo } from "react-native";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AlertDialog,
  AlertDialogButton,
} from "@/components/ui/alert-dialog/AlertDialog";
import { Header, useHeaderHeight } from "@/components/ui/header/Header";
import { HeaderBackButton } from "@/components/ui/header/HeaderBackButton";
import { useHeaderAwareScrollHandler } from "@/components/ui/header/useHeaderAwareScrollHandler";
import { Heading } from "@/components/ui/heading/Heading";
import { IconButton } from "@/components/ui/icon-button/IconButton";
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
import { snackbarPresets } from "@/components/ui/snackbar/snackbar.presets";
import { isWeb } from "@/constants/platform.constants";
import {
  linkDetailHref,
  moveLinksHref,
  ROUTES,
} from "@/constants/routes.constants";
import { useScreenBottomPadding } from "@/hooks/useScreenBottomPadding";
import { getBottomGap } from "@/lib/bottomGap";
import { COPY_FAILED_MESSAGE, shareUrl } from "@/utils/share";
import { SYSTEM_FOLDERS, TRASH_FOLDER } from "./archive.constants";
import type { LinkSortOption } from "./archive.types";
import { isFolderRouteId, toLinkListParams } from "./archive.utils";
import { ArchiveDetailPopover } from "./components/ArchiveDetailPopover";
import { EmptyLinks } from "./components/EmptyLinks";
import { LinkContextMenu } from "./components/LinkContextMenu";

// 헤더 타이틀 — 이동 시 넘어온 폴더명을 우선 쓰고, 없으면 시스템 폴더명으로 폴백한다.
function resolveTitle(id: string | undefined, name?: string): string {
  if (name) return name;
  return SYSTEM_FOLDERS.find((folder) => folder.id === id)?.name ?? "";
}

// 선택 모드의 헤더 타이틀. 선택 모드가 아니면 null.
function resolveSelectionTitle(
  selectedIds: number[] | null,
  isTrash: boolean,
): string | null {
  if (selectedIds === null) return null;
  if (selectedIds.length > 0) return `${selectedIds.length}개 선택`;
  // 고르기 전 타이틀은 그 모드가 무엇을 위한 것인지 알려준다(복구 / 선택).
  return isTrash ? "복구하기" : "선택하기";
}

// 웹 알림 영역 — 문구보다 먼저 있어야 바뀐 문구를 읽으므로 선택 모드 전후로 같은 자리에 둔다.
function LiveTitle({ children }: { children: string }) {
  return (
    <View testID="archive-detail-title" aria-live="polite" className="shrink">
      <Heading numberOfLines={1}>{children}</Heading>
    </View>
  );
}

/** 사용자 폴더 상세에서만 "원래 폴더"가 있다 — 이동 시트가 그 폴더를 미리 골라둔다. */
function toUserFolderId(id?: string): string | undefined {
  return id && /^[1-9]\d*$/.test(id) ? id : undefined;
}

// 화면 가운데 안내 문구 — 없음·빈 목록·에러 상태가 공유한다. 헤더가 오버레이라 그 높이만큼 내려 가운데를 맞춘다.
function CenteredMessage({ children }: { children: React.ReactNode }) {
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

export function ArchiveDetailScreen() {
  const { id, name } = useLocalSearchParams<{ id?: string; name?: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { show } = useSnackbar();
  const { mutateAsync: deleteLink } = useDeleteLinkMutation();
  const { mutateAsync: restoreLink } = useRestoreLinkMutation();

  // 최근 삭제 폴더는 할 수 있는 게 복구뿐이라 검색·메뉴·하단 액션이 모두 다르다
  // (Figma "보관함 - 최근 삭제된 링크" 62:7541).
  const isTrash = id === TRASH_FOLDER.id;

  const [sort, setSort] = useState<LinkSortOption>("latest");
  // 선택 모드가 아니면 null. 모드 진입 여부와 선택 목록이 한 상태라 둘이 어긋나지 않는다.
  const [selectedIds, setSelectedIds] = useState<number[] | null>(null);
  // 삭제 확인 중인 링크들. null 이면 다이얼로그가 닫힌 상태다.
  const [idsToDelete, setIdsToDelete] = useState<number[] | null>(null);

  const isSelecting = selectedIds !== null;
  const selectionTitle = resolveSelectionTitle(selectedIds, isTrash);

  // 앱은 직접 읽어 준다 — iOS 에는 live region 이 없고, TalkBack 은 글자만 바뀌면 읽지 않는다.
  // iOS 에서 카드의 "선택됨" 안내를 끊지 않게 queue 로 뒤에 잇는다.
  useEffect(() => {
    if (isWeb || selectionTitle === null) return;
    AccessibilityInfo.announceForAccessibilityWithOptions(selectionTitle, {
      queue: true,
    });
  }, [selectionTitle]);

  const toggleSelection = (linkId: number) => {
    setSelectedIds((current) => {
      if (current === null) return current;
      return current.includes(linkId)
        ? current.filter((selected) => selected !== linkId)
        : [...current, linkId];
    });
  };

  const handleMove = (linkIds: number[]) => {
    // 옮긴 링크는 이 폴더에서 사라지므로 선택을 남겨두면 보이지 않는 링크가 선택된 채로 남는다.
    setSelectedIds(null);
    router.push(moveLinksHref(linkIds, toUserFolderId(id)));
  };

  // 목록 응답엔 원문 url 이 없어 상세를 따로 조회한다. 공유를 누른 뒤에 조회하면
  // 사용자 제스처와 같은 태스크를 벗어나 iOS 사파리가 share() 를 거부하므로,
  // 메뉴가 열리는 시점에 미리 받아둔다.
  const prefetchLinkUrl = (linkId: number) => {
    queryClient.prefetchQuery(linkQueries.detail(String(linkId)));
  };

  const handleShare = async (linkId: number) => {
    const detailQuery = linkQueries.detail(String(linkId));
    // 받기 전이어도 주소를 기다리지 않고 넘겨야 제스처와 같은 태스크에서 공유·복사를 시작한다.
    const url =
      queryClient.getQueryData(detailQuery.queryKey)?.url ??
      queryClient.fetchQuery(detailQuery).then((detail) => detail.url);
    try {
      const result = await shareUrl(url);
      if (result === "copied") {
        show({ message: "링크 주소를 복사했어요." });
      }
      if (result === "copy-failed") {
        show({ message: COPY_FAILED_MESSAGE });
      }
    } catch {
      show({ message: "링크를 공유하지 못했어요. 다시 시도해주세요." });
    }
  };

  const handleRestore = async (linkIds: number[]) => {
    try {
      // 벌크 API 가 없어 링크마다 보낸다.
      await Promise.all(linkIds.map((linkId) => restoreLink(linkId)));
      setSelectedIds(null);
      show(
        snackbarPresets.success(
          "링크를 복구했어요. 미분류에서 확인할 수 있어요.",
        ),
      );
    } catch {
      show({ message: "링크를 복구하지 못했어요. 다시 시도해주세요." });
    }
  };

  const handleConfirmDelete = async () => {
    if (!idsToDelete) {
      return;
    }
    setIdsToDelete(null);

    try {
      // 벌크 API 가 없어 링크마다 보낸다.
      await Promise.all(idsToDelete.map((linkId) => deleteLink(linkId)));
      setSelectedIds(null);
    } catch {
      show({ message: "링크를 삭제하지 못했어요. 다시 시도해주세요." });
    }
  };

  const title = (
    <LiveTitle>{selectionTitle ?? resolveTitle(id, name)}</LiveTitle>
  );

  const header = isSelecting ? (
    <Header
      scrollScope="archive-detail"
      title={title}
      right={
        <IconButton
          iconNode={Check}
          accessibilityLabel="완료"
          onPress={() => setSelectedIds(null)}
        />
      }
    />
  ) : (
    <Header
      scrollScope="archive-detail"
      left={<HeaderBackButton />}
      title={title}
      right={
        <>
          {/* 최근 삭제 폴더에는 검색이 없다(시안 62:7542). */}
          {!isTrash && (
            <IconButton
              iconNode={Search}
              accessibilityLabel="검색"
              onPress={() => router.navigate(ROUTES.SEARCH)}
            />
          )}
          <ArchiveDetailPopover
            sort={sort}
            variant={isTrash ? "trash" : "default"}
            onSortChange={setSort}
            onSelectMode={() => setSelectedIds([])}
          />
        </>
      }
    />
  );

  return (
    <View className="flex-1">
      <Stack.Screen
        options={{
          // 시안(header / scroll): 배경 있는 헤더는 스크롤 시 콘텐츠와 함께 밀려 올라간다 — 홈처럼
          // 투명 오버레이로 얹고 콘텐츠가 헤더 높이만큼 아래에서 시작한다.
          headerTransparent: true,
          // Android 에서 ScrollView 의 bg 클래스가 이 라우트에선 칠해지지 않아 흰 배경이
          // 드러난다 — 탭 sceneStyle 과 같은 방식으로 씬을 직접 칠한다(raw hex, 신규 base).
          contentStyle: { backgroundColor: "#1a1a1a" },
          header: () => header,
        }}
      />
      <ArchiveDetailContent
        id={id}
        sort={sort}
        isTrash={isTrash}
        selectedIds={selectedIds}
        onOpenLink={(linkId) => router.push(linkDetailHref(String(linkId)))}
        onToggleSelection={toggleSelection}
        onMenuOpen={prefetchLinkUrl}
        onMove={(linkId) => handleMove([linkId])}
        onShare={handleShare}
        onDelete={(linkId) => setIdsToDelete([linkId])}
        onRestore={(linkId) => handleRestore([linkId])}
      />

      {isSelecting && (
        <SelectionActionBar>
          {isTrash ? (
            <ActionButton
              size="small"
              className="self-start"
              disabled={selectedIds.length === 0}
              onPress={() => handleRestore(selectedIds)}
            >
              복구하기
            </ActionButton>
          ) : (
            <>
              <ActionButton
                size="small"
                className="self-start"
                disabled={selectedIds.length === 0}
                onPress={() => handleMove(selectedIds)}
              >
                폴더 이동
              </ActionButton>
              <ActionButton
                size="small"
                variant="destructive"
                className="self-start"
                disabled={selectedIds.length === 0}
                onPress={() => setIdsToDelete(selectedIds)}
              >
                링크 삭제
              </ActionButton>
            </>
          )}
        </SelectionActionBar>
      )}

      <AlertDialog
        isOpen={idsToDelete !== null}
        onClose={() => setIdsToDelete(null)}
        title="링크를 삭제할까요?"
        description="최근 삭제된 링크에 30일 동안 보관돼요."
        actions={
          <>
            <AlertDialogButton
              label="취소"
              variant="secondary"
              onPress={() => setIdsToDelete(null)}
            />
            <AlertDialogButton
              label="삭제"
              variant="destructive"
              onPress={handleConfirmDelete}
            />
          </>
        }
      />
    </View>
  );
}

interface ArchiveDetailContentProps {
  id?: string;
  sort: LinkSortOption;
  /** 최근 삭제 폴더 — 카드 메뉴가 복구 하나뿐이다. */
  isTrash: boolean;
  /** null 이면 선택 모드가 아니다. */
  selectedIds: number[] | null;
  onOpenLink: (linkId: number) => void;
  onToggleSelection: (linkId: number) => void;
  /** 컨텍스트 메뉴가 열릴 때 — 공유에 쓸 원문 URL 을 미리 받아둔다. */
  onMenuOpen: (linkId: number) => void;
  onMove: (linkId: number) => void;
  onShare: (linkId: number) => void;
  onDelete: (linkId: number) => void;
  onRestore: (linkId: number) => void;
}

function ArchiveDetailContent({
  id,
  sort,
  ...listProps
}: ArchiveDetailContentProps) {
  const headerHeight = useHeaderHeight();
  // 잘못된 id 는 조회 이전 분기라 경계 밖에 남는다 — useSuspenseQuery 는 끌 수 없어서
  // 여기서 막지 않으면 NaN 파라미터가 서버로 새어나간다.
  if (!isFolderRouteId(id)) {
    return (
      <CenteredMessage>
        <Text variant="body-2-normal" className="text-text-alternative">
          폴더를 찾을 수 없어요.
        </Text>
      </CenteredMessage>
    );
  }

  return (
    <AsyncBoundary
      resetKeys={[id, sort]}
      pending={
        <View
          className="flex-1 items-center justify-center bg-background-base"
          style={{ paddingTop: headerHeight }}
        >
          <ActivityIndicator testID="archive-detail-loading" />
        </View>
      }
      fallback={({ reset }) => (
        <CenteredMessage>
          <Text variant="body-2-normal" className="text-text-alternative">
            링크를 불러오지 못했어요.
          </Text>
          <Pressable accessibilityRole="button" onPress={reset}>
            <Text variant="label-1" className="text-old-icon-accent">
              다시 시도
            </Text>
          </Pressable>
        </CenteredMessage>
      )}
    >
      <ArchiveDetailLinkList folderId={id} sort={sort} {...listProps} />
    </AsyncBoundary>
  );
}

interface ArchiveDetailLinkListProps
  extends Omit<ArchiveDetailContentProps, "id" | "sort"> {
  folderId: string;
  sort: LinkSortOption;
}

function ArchiveDetailLinkList({
  folderId,
  sort,
  selectedIds,
  ...itemProps
}: ArchiveDetailLinkListProps) {
  const scrollHandler = useHeaderAwareScrollHandler("archive-detail");
  const headerHeight = useHeaderHeight();
  const bottomPadding = useScreenBottomPadding();
  const {
    data: links,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useSuspenseInfiniteQuery(
    linkQueries.infiniteList(toLinkListParams(folderId, sort)),
  );
  const { columns, tileWidth, onLayout } = useLinkGridLayout({
    horizontalPadding: GRID_HORIZONTAL_PADDING * 2,
  });

  if (links.length === 0) {
    return <EmptyLinks folderId={folderId} />;
  }

  return (
    <Animated.FlatList
      // numColumns 는 마운트 뒤 바꿀 수 없어 열 수가 바뀌면 다시 그린다.
      key={columns}
      testID="archive-link-grid"
      className="flex-1 bg-background-base"
      data={links}
      keyExtractor={(link: Link) => String(link.linkId)}
      numColumns={columns}
      onLayout={onLayout}
      renderItem={({ item }: ListRenderItemInfo<Link>) => (
        <LinkGridItem
          link={item}
          tileWidth={tileWidth}
          selectedIds={selectedIds}
          {...itemProps}
        />
      )}
      showsVerticalScrollIndicator={false}
      onScroll={scrollHandler}
      scrollEventThrottle={16}
      // 커서 페이지네이션 — 끝에 다다르면 다음 페이지를 이어 붙인다.
      onEndReached={() => {
        if (hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
      }}
      onEndReachedThreshold={0.5}
      ListFooterComponent={
        isFetchingNextPage ? (
          <ActivityIndicator className="py-4" color="#a0a0a0" />
        ) : null
      }
      columnWrapperStyle={styles.linkGridRow}
      contentContainerStyle={[
        styles.linkGridContent,
        // 헤더가 투명 오버레이라 콘텐츠가 그 아래에서 시작한다.
        // 마지막 줄에도 줄 간격(marginBottom)이 붙어 있어 그만큼 빼야 끝 여백이 시안과 같다.
        {
          paddingTop: headerHeight + GRID_TOP_PADDING,
          paddingBottom: bottomPadding - LINK_GRID_ROW_GAP,
        },
        // 선택 모드에서는 하단 액션 바가 마지막 줄을 가리지 않도록 여백을 더 준다.
        selectedIds !== null && styles.linkGridContentSelecting,
      ]}
    />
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
  linkGridContentSelecting: {
    paddingBottom: 130,
  },
});

interface LinkGridItemProps
  extends Omit<ArchiveDetailLinkListProps, "folderId" | "sort"> {
  link: Link;
  tileWidth: number;
}

// 선택 모드에서는 탭이 선택 토글이 되고 컨텍스트 메뉴도 열리지 않는다.
function LinkGridItem({
  link,
  tileWidth,
  isTrash,
  selectedIds,
  onOpenLink,
  onToggleSelection,
  onMenuOpen,
  onMove,
  onShare,
  onDelete,
  onRestore,
}: LinkGridItemProps) {
  if (selectedIds !== null) {
    return (
      <LinkTile
        link={link}
        width={tileWidth}
        isSelected={selectedIds.includes(link.linkId)}
        onPress={() => onToggleSelection(link.linkId)}
      />
    );
  }

  if (isTrash) {
    return (
      <LinkContextMenu
        link={link}
        tileWidth={tileWidth}
        variant="trash"
        onOpenLink={() => onOpenLink(link.linkId)}
        onRestore={() => onRestore(link.linkId)}
      />
    );
  }

  return (
    <LinkContextMenu
      link={link}
      tileWidth={tileWidth}
      onOpenLink={() => onOpenLink(link.linkId)}
      onOpen={() => onMenuOpen(link.linkId)}
      onMove={() => onMove(link.linkId)}
      onShare={() => onShare(link.linkId)}
      onDelete={() => onDelete(link.linkId)}
    />
  );
}

// Figma "선택하기" 하단 액션 — 콘텐츠가 비쳐 보이도록 배경색으로 페이드하는 딤 위에 얹는다.
const SELECTION_BAR_GRADIENT = [
  "rgba(14, 14, 19, 0)",
  "rgb(14, 14, 19)",
] as const;

// ActionButton small 의 높이.
const SELECTION_BUTTON_HEIGHT = 44;

interface SelectionActionBarProps {
  /** 폴더마다 할 수 있는 동작이 달라 버튼은 호출부가 넣는다(기본: 이동·삭제 / 최근 삭제: 복구). */
  children: React.ReactNode;
}

function SelectionActionBar({ children }: SelectionActionBarProps) {
  const insets = useSafeAreaInsets();
  // 시안 1:1754: 버튼 아래 여백 28.
  const paddingBottom = getBottomGap(insets.bottom, 28);
  useSnackbarBottomInset(SELECTION_BUTTON_HEIGHT + paddingBottom);

  return (
    <View
      style={[pointerEventsStyles.boxNone, { paddingBottom }]}
      className="absolute right-0 bottom-0 left-0 items-center pt-11"
    >
      {/* expo-linear-gradient 는 NativeWind className 을 받지 않아(무시된다) 배경만 style 로 채운다. */}
      <LinearGradient
        colors={SELECTION_BAR_GRADIENT}
        style={[StyleSheet.absoluteFill, pointerEventsStyles.none]}
      />
      <View className="flex-row gap-2">{children}</View>
    </View>
  );
}
