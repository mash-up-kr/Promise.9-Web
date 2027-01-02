import { AsyncBoundary } from "@promise9/ui/async-boundary/AsyncBoundary";
import { ListGroup } from "@promise9/ui/list-group/ListGroup";
import { ListSection } from "@promise9/ui/list-section/ListSection";
import { Text } from "@promise9/ui/text/Text";
import { isFolderOrderMismatchError } from "@shared/entities/folder/folder.errors";
import {
  folderQueries,
  useDeleteFolderMutation,
  useReorderFoldersMutation,
  useShareFolderMutation,
  useUnshareFolderMutation,
} from "@shared/entities/folder/folder.queries";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Tabs, useRouter } from "expo-router";
import { Check, Search } from "lucide-react-native";
import { type ReactNode, useCallback, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, {
  useAnimatedRef,
  useScrollOffset,
  useSharedValue,
} from "react-native-reanimated";
import {
  AlertDialog,
  AlertDialogButton,
} from "@/components/ui/alert-dialog/AlertDialog";
import { Header, useHeaderHeight } from "@/components/ui/header/Header";
import { useHeaderAwareScrollHandler } from "@/components/ui/header/useHeaderAwareScrollHandler";
import { IconButton } from "@/components/ui/icon-button/IconButton";
import { useSnackbar } from "@/components/ui/snackbar/SnackbarProvider";
import { snackbarPresets } from "@/components/ui/snackbar/snackbar.presets";
import { useTabScreenBottomPadding } from "@/components/ui/tab-bar/useTabScreenBottomPadding";
import { isWeb } from "@/constants/platform.constants";
import { sharedFolderUrl } from "@/constants/routes.constants";
import { COPY_FAILED_MESSAGE, copyToClipboard, shareUrl } from "@/utils/share";
import { SYSTEM_FOLDERS } from "./archive.constants";
import type { ArchiveFolder, SystemFolderKey } from "./archive.types";
import { applyFolderOrder, toArchiveFolderData } from "./archive.utils";
import { ArchiveMoreMenu } from "./components/ArchiveMoreMenu";

import { FolderContextMenu } from "./components/FolderContextMenu";
import { FolderItem } from "./components/FolderItem";
import { FolderListSkeleton } from "./components/FolderListSkeleton";
import { NewFolderButton } from "./components/NewFolderButton";
import { SortableFolderList } from "./components/SortableFolderList";

type OpenFolderHandler = (id: string, name: string) => void;

const SNACKBAR_FOLDER_NAME_MAX = 10;

function folderDeleteDescription({ count, isShared }: ArchiveFolder) {
  if (count === 0) return undefined;
  const notice = isShared
    ? "폴더를 공유받은 사람도 더 이상 볼 수 없어요."
    : "삭제된 링크는 30일 동안 보관돼요.";
  return `링크 ${count}개도 함께 삭제돼요.\n${notice}`;
}

function folderDeletedMessage({ name, count }: ArchiveFolder) {
  const shortName =
    name.length > SNACKBAR_FOLDER_NAME_MAX
      ? `${name.slice(0, SNACKBAR_FOLDER_NAME_MAX)}…`
      : name;
  return count === 0
    ? `'${shortName}' 폴더를 삭제했어요`
    : `'${shortName}' 폴더와 링크 ${count}개를 삭제했어요`;
}

export function ArchiveScreen() {
  const router = useRouter();
  const listBottomPadding = useTabScreenBottomPadding();

  const { show } = useSnackbar();
  const { mutate: saveOrder } = useReorderFoldersMutation();
  const { mutate: deleteFolder } = useDeleteFolderMutation();
  const { mutateAsync: shareFolder } = useShareFolderMutation();
  const { mutate: unshareFolder } = useUnshareFolderMutation();

  // 삭제 확인 중인 폴더. null 이면 다이얼로그가 닫힌 상태다.
  const [folderToDelete, setFolderToDelete] = useState<ArchiveFolder | null>(
    null,
  );
  const [folderToUnshare, setFolderToUnshare] = useState<ArchiveFolder | null>(
    null,
  );

  // 헤더가 경계 밖이라 편집 모드·편집 중 순서는 여기서 들고 있는다(완료 버튼이 헤더에 있다).
  const [isReordering, setIsReordering] = useState(false);
  // 드래그로 바뀐 순서(id). 편집 세션 동안만 유지하고, 저장·취소 후엔 비워 서버 순서를 따른다.
  const [orderedIds, setOrderedIds] = useState<string[]>([]);

  const finishReordering = useCallback(() => {
    setIsReordering(false);

    // 드래그를 안 했으면 보낼 변경이 없다 — 서버 순서 그대로다.
    if (orderedIds.length === 0) {
      return;
    }

    saveOrder(orderedIds, {
      onError: (error) => {
        show({
          message: isFolderOrderMismatchError(error)
            ? "폴더 목록이 변경되어 순서를 저장하지 못했어요."
            : "폴더 순서를 저장하지 못했어요. 다시 시도해주세요.",
        });
      },
      // 성공하면 재조회 결과가, 실패하면 기존 서버 순서가 정답이므로 어느 쪽이든 로컬 순서를
      // 버린다. 응답 전에 버리면 그 사이 낡은 서버 순서가 잠깐 보였다가 다시 튄다.
      onSettled: () => setOrderedIds([]),
    });
  }, [orderedIds, saveOrder, show]);

  const handleOpenFolder = useCallback<OpenFolderHandler>(
    (id, name) => {
      // 상세 헤더 타이틀로 쓰도록 폴더명도 함께 넘긴다.
      router.push({ pathname: "/archive/[id]", params: { id, name } });
    },
    [router],
  );

  const handleAddFolder = useCallback(() => {
    router.push("/create-folder");
  }, [router]);

  // 목록이 이미 이름·색을 갖고 있어 편집 시트가 상세를 다시 조회하지 않도록 함께 넘긴다.
  const handleEditFolder = useCallback(
    (folder: ArchiveFolder) => {
      router.push({
        pathname: "/edit-folder",
        params: { id: folder.id, name: folder.name, color: folder.tone },
      });
    },
    [router],
  );

  const handleConfirmDelete = useCallback(() => {
    if (!folderToDelete) {
      return;
    }
    deleteFolder(folderToDelete.id, {
      onSuccess: () =>
        show(snackbarPresets.success(folderDeletedMessage(folderToDelete))),
      onError: () =>
        show({ message: "폴더를 삭제하지 못했어요. 다시 시도해주세요." }),
    });
    setFolderToDelete(null);
  }, [deleteFolder, folderToDelete, show]);

  // 웹은 늘 복사(시안). 토큰을 모르면 공유 요청과 함께 복사를 예약한다(copyToClipboard).
  const handleShareFolder = useCallback(
    async (folder: ArchiveFolder, currentShareToken: string | null) => {
      const showCopied = () =>
        show(snackbarPresets.success("공유 링크를 복사했어요"));
      const showShareFailed = () =>
        show(
          snackbarPresets.failed(
            "폴더를 공유하지 못했어요. 다시 시도해주세요.",
          ),
        );
      // 공유는 이미 켜졌으니 공유 실패와 구분한다. 다시 시도는 새 클릭이라 바로 복사된다.
      const showCopyFailed = (shareToken: string) =>
        show(
          snackbarPresets.failed(
            COPY_FAILED_MESSAGE,
            () => void copyUrl(shareToken),
          ),
        );
      const copyUrl = async (shareToken: string) => {
        const isCopied = await copyToClipboard(sharedFolderUrl(shareToken));
        if (isCopied) showCopied();
        else showCopyFailed(shareToken);
      };

      if (!isWeb) {
        try {
          const shareToken =
            currentShareToken ?? (await shareFolder(folder.id)).shareToken;
          const result = await shareUrl(
            sharedFolderUrl(shareToken),
            folder.name,
          );
          if (result === "copied") showCopied();
          else if (result === "copy-failed") showCopyFailed(shareToken);
        } catch {
          showShareFailed();
        }
        return;
      }

      if (currentShareToken) return copyUrl(currentShareToken);
      const sharing = shareFolder(folder.id);
      try {
        const isCopied = await copyToClipboard(
          sharing.then(({ shareToken }) => sharedFolderUrl(shareToken)),
        );
        if (isCopied) showCopied();
        else showCopyFailed((await sharing).shareToken);
      } catch {
        showShareFailed();
      }
    },
    [shareFolder, show],
  );

  const handleConfirmUnshare = useCallback(() => {
    if (!folderToUnshare) {
      return;
    }
    unshareFolder(folderToUnshare.id, {
      onSuccess: () => show(snackbarPresets.success("폴더 공유를 껐어요")),
      onError: () =>
        show(
          snackbarPresets.failed(
            "폴더 공유를 끄지 못했어요. 다시 시도해주세요.",
          ),
        ),
    });
    setFolderToUnshare(null);
  }, [folderToUnshare, show, unshareFolder]);

  const headerRight = isReordering ? (
    <IconButton
      iconNode={Check}
      accessibilityLabel="완료"
      onPress={finishReordering}
    />
  ) : (
    <>
      <IconButton
        iconNode={Search}
        accessibilityLabel="검색"
        onPress={() => router.navigate("/search")}
      />
      <ArchiveMoreMenu
        onCreateFolder={handleAddFolder}
        onEditOrder={() => setIsReordering(true)}
      />
    </>
  );

  const headerHeight = useHeaderHeight();

  return (
    <View className="flex-1 bg-background-base">
      {/* 헤더는 편집 모드에 따라 바뀌어 화면이 탭 헤더 슬롯에 넘긴다(탭 기본은 숨김). 슬롯은 투명
          오버레이라 시안(header / scroll)대로 스크롤 시 헤더가 콘텐츠와 함께 밀려 올라간다. */}
      <Tabs.Screen
        options={{
          headerShown: true,
          header: () => (
            <Header scrollScope="archive" title="보관함" right={headerRight} />
          ),
        }}
      />
      <AsyncBoundary
        // 기본 폴더는 이름·순서가 고정이라 응답을 기다리지 않고 그대로 보여주고,
        // 서버에서 오는 링크 수와 내 폴더 목록만 스켈레톤으로 채운다.
        pending={
          <ArchiveScrollContent bottomPadding={listBottomPadding}>
            <BasicFolderSection onOpenFolder={handleOpenFolder} />
            <ListSection title="내 폴더">
              <FolderListSkeleton />
            </ListSection>
          </ArchiveScrollContent>
        }
        fallback={({ reset }) => (
          <View
            className="flex-1 items-center justify-center gap-3 px-5"
            style={{ paddingTop: headerHeight }}
          >
            <Text variant="body-2-normal" className="text-text-alternative">
              폴더를 불러오지 못했어요.
            </Text>
            <Pressable accessibilityRole="button" onPress={reset}>
              <Text variant="label-1" className="text-icon-accent">
                다시 시도
              </Text>
            </Pressable>
          </View>
        )}
      >
        <ArchiveFolders
          isReordering={isReordering}
          orderedIds={orderedIds}
          onReorder={setOrderedIds}
          bottomPadding={listBottomPadding}
          onOpenFolder={handleOpenFolder}
          onAddFolder={handleAddFolder}
          onEditFolder={handleEditFolder}
          onShareFolder={handleShareFolder}
          onStopSharingFolder={setFolderToUnshare}
          onDeleteFolder={setFolderToDelete}
        />
      </AsyncBoundary>

      <AlertDialog
        isOpen={folderToUnshare !== null}
        onClose={() => setFolderToUnshare(null)}
        title="폴더 공유를 끌까요?"
        description="공유 링크로 더 이상 이 폴더를 볼 수 없어요. 이미 저장한 사람의 폴더는 그대로 남아있어요."
        actions={
          <>
            <AlertDialogButton
              label="취소"
              variant="secondary"
              onPress={() => setFolderToUnshare(null)}
            />
            <AlertDialogButton
              label="공유 끄기"
              variant="primary"
              onPress={handleConfirmUnshare}
            />
          </>
        }
      />

      <AlertDialog
        isOpen={folderToDelete !== null}
        onClose={() => setFolderToDelete(null)}
        title="폴더를 삭제할까요?"
        description={
          folderToDelete ? folderDeleteDescription(folderToDelete) : undefined
        }
        actions={
          <>
            <AlertDialogButton
              label="취소"
              variant="secondary"
              onPress={() => setFolderToDelete(null)}
            />
            <AlertDialogButton
              label="폴더 삭제"
              variant="destructive"
              onPress={handleConfirmDelete}
            />
          </>
        }
      />
    </View>
  );
}

interface ArchiveFoldersProps {
  isReordering: boolean;
  /** 편집 중 순서(id). 비어 있으면 서버 순서를 그대로 쓴다. */
  orderedIds: string[];
  onReorder: (orderedIds: string[]) => void;
  bottomPadding: number;
  onOpenFolder: OpenFolderHandler;
  onAddFolder: () => void;
  onEditFolder: (folder: ArchiveFolder) => void;
  onShareFolder: (folder: ArchiveFolder, shareToken: string | null) => void;
  onStopSharingFolder: (folder: ArchiveFolder) => void;
  onDeleteFolder: (folder: ArchiveFolder) => void;
}

function ArchiveFolders({
  isReordering,
  orderedIds,
  onReorder,
  bottomPadding,
  onOpenFolder,
  onAddFolder,
  onEditFolder,
  onShareFolder,
  onStopSharingFolder,
  onDeleteFolder,
}: ArchiveFoldersProps) {
  const { data } = useSuspenseQuery({
    ...folderQueries.list(),
    select: toArchiveFolderData,
  });

  // 서버 데이터를 복사하지 않고 순서(id)만 들고 있다가 렌더 시 적용한다. 편집 중 재조회가
  // 일어나도 사용자가 드래그한 순서가 유지되고, 저장 후엔 순서를 비워 서버 값이 정답이 된다.
  const myFolders = useMemo(
    () => applyFolderOrder(data.myFolders, orderedIds),
    [data.myFolders, orderedIds],
  );

  // 편집 모드에선 기본 폴더를 읽기 전용(탭 비활성)으로 헤더에 재사용한다.
  const basicSection = (
    <BasicFolderSection
      counts={data.systemFolderCounts}
      onOpenFolder={isReordering ? undefined : onOpenFolder}
    />
  );

  if (isReordering) {
    return (
      <ReorderableFolders
        folders={myFolders}
        onReorder={onReorder}
        bottomPadding={bottomPadding}
        onAddFolder={onAddFolder}
      >
        {basicSection}
      </ReorderableFolders>
    );
  }

  return (
    <ArchiveScrollContent bottomPadding={bottomPadding}>
      {basicSection}
      <ListSection
        title="내 폴더"
        action={
          myFolders.length > 0
            ? { label: "폴더 추가", onPress: onAddFolder }
            : undefined
        }
      >
        {myFolders.length === 0 ? (
          <NewFolderButton onPress={onAddFolder} />
        ) : (
          <ListGroup>
            {myFolders.map((folder) => (
              <FolderContextMenu
                key={folder.id}
                folder={folder}
                onOpenFolder={() => onOpenFolder(folder.id, folder.name)}
                onEdit={() => onEditFolder(folder)}
                onShare={(shareToken) => onShareFolder(folder, shareToken)}
                onStopSharing={() => onStopSharingFolder(folder)}
                onDelete={() => onDeleteFolder(folder)}
              />
            ))}
          </ListGroup>
        )}
      </ListSection>
    </ArchiveScrollContent>
  );
}

interface ReorderableFoldersProps {
  folders: ArchiveFolder[];
  onReorder: (orderedIds: string[]) => void;
  bottomPadding: number;
  onAddFolder: () => void;
  children: ReactNode;
}

/**
 * 정렬 편집 모드 본문. 스크롤 위치를 재는 훅이 ScrollView 와 함께 생기고 사라져야 한다 —
 * 일반 모드까지 살아 있으면 다음 편집이 이전 스크롤 값에서 시작한다.
 */
function ReorderableFolders({
  folders,
  onReorder,
  bottomPadding,
  onAddFolder,
  children,
}: ReorderableFoldersProps) {
  const headerHeight = useHeaderHeight();
  // 드래그 중에는 바깥 ScrollView 스크롤을 끄고, 자동 스크롤(scrollTo)만 동작시킨다.
  const [isDragging, setIsDragging] = useState(false);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollOffset = useScrollOffset(scrollRef);
  const scrollContentHeight = useSharedValue(0);

  // 드래그 제스처가 매 렌더마다 재생성되지 않도록 안정된 참조로 유지한다
  // (SortableFolderItem 의 gesture useMemo 가 이 콜백에 의존한다).
  const handleReorder = useCallback(
    (next: ArchiveFolder[]) => {
      onReorder(next.map((folder) => folder.id));
    },
    [onReorder],
  );

  return (
    <Animated.ScrollView
      ref={scrollRef}
      scrollEnabled={!isDragging}
      showsVerticalScrollIndicator={false}
      onContentSizeChange={(_width, height) => {
        scrollContentHeight.value = height;
      }}
    >
      <View
        className="gap-12"
        style={{
          paddingTop: headerHeight + CONTENT_TOP_PADDING,
          paddingBottom: bottomPadding,
        }}
      >
        {children}
        <ListSection
          title="내 폴더"
          action={{ label: "폴더 추가", onPress: onAddFolder }}
        >
          <SortableFolderList
            folders={folders}
            onReorder={handleReorder}
            scrollRef={scrollRef}
            scrollOffset={scrollOffset}
            scrollContentHeight={scrollContentHeight}
            onDraggingChange={setIsDragging}
          />
        </ListSection>
      </View>
    </Animated.ScrollView>
  );
}

/** 기본 폴더 섹션. `counts` 가 없으면(로딩 중) 링크 수 자리는 스켈레톤이 된다. */
function BasicFolderSection({
  counts,
  onOpenFolder,
}: {
  counts?: Record<SystemFolderKey, number>;
  onOpenFolder?: OpenFolderHandler;
}) {
  return (
    <ListSection title="기본 폴더">
      <ListGroup>
        {SYSTEM_FOLDERS.map((folder) => (
          <FolderItem
            key={folder.id}
            name={folder.name}
            count={counts?.[folder.countKey]}
            onPress={
              onOpenFolder
                ? () => onOpenFolder(folder.id, folder.name)
                : undefined
            }
          />
        ))}
      </ListGroup>
    </ListSection>
  );
}

// 헤더 아래 첫 섹션까지의 여백(시안 pt-5).
const CONTENT_TOP_PADDING = 20;

/** 로딩·일반 모드가 공유하는 스크롤 본문 껍데기. */
function ArchiveScrollContent({
  bottomPadding,
  children,
}: {
  bottomPadding: number;
  children: ReactNode;
}) {
  // 정렬 편집 모드 스크롤러는 드래그 자동 스크롤 전용이라 헤더 연동은 일반 모드에만 건다.
  const scrollHandler = useHeaderAwareScrollHandler("archive");
  const headerHeight = useHeaderHeight();

  return (
    <Animated.ScrollView
      showsVerticalScrollIndicator={false}
      onScroll={scrollHandler}
      scrollEventThrottle={16}
    >
      {/* 헤더가 투명 오버레이라 콘텐츠가 그 아래에서 시작한다. */}
      <View
        testID="archive-scroll-content"
        className="gap-12"
        style={{
          paddingTop: headerHeight + CONTENT_TOP_PADDING,
          paddingBottom: bottomPadding,
        }}
      >
        {children}
      </View>
    </Animated.ScrollView>
  );
}
