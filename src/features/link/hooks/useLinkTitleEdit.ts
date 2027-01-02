import { useUpdateLinkMutation } from "@shared/entities/link/link.queries";
import type { LinkDetail } from "@shared/types/link.types";
import { useRef, useState } from "react";

import { useSnackbar } from "@/components/ui/snackbar/SnackbarProvider";
import { snackbarPresets } from "@/components/ui/snackbar/snackbar.presets";

import { EMPTY_TITLE_PLACEHOLDER } from "../components/TitleField";
import { normalizeCustomTitle, toCustomTitle } from "../link.utils";
import { markTitleEditHelpDone } from "../titleEditHelpStorage";

// 웹은 뒤로 버튼·링크를 누르는 순간 입력칸 blur 가 먼저 저장한다 — 이 시간 안에 화면을 떠나면 떠나며 저장한 것으로 본다.
// ponytail: 시간으로 가른다. 완료 버튼·return 으로 끝내고 곧바로 떠나도 되돌리기가 뜬다.
const LEAVE_AFTER_SAVE_MS = 1000;

// 링크별 마지막 저장 — 떠난 화면의 스낵바가 다시 연 화면에서 저장한 제목을 덮지 않게 화면 밖에 둔다.
const latestSaveIds = new Map<number, symbol>();

interface FinishedSave {
  savedAt: number;
  /** 저장 결과를 기다려 되돌리기 스낵바를 띄운다. */
  offerUndo: () => void;
}

/** 링크 상세의 제목 수정 — 끝내면 바로 저장하고(시안 ⑤), 바꾼 게 없으면 요청하지 않는다. */
export function useLinkTitleEdit(linkDetail: LinkDetail) {
  const { show } = useSnackbar();
  const {
    mutateAsync: updateTitle,
    variables,
    isPending,
  } = useUpdateLinkMutation();
  // null 이면 읽기 상태.
  const [draft, setDraft] = useState<string | null>(null);
  // 완료(return)와 blur 가 한 번에 와도 한 번만 끝낸다.
  const isEditingRef = useRef(false);
  const initialDraftRef = useRef<string | null>(null);
  const lastFinishedRef = useRef<FinishedSave | null>(null);

  // 저장 중에만 보낸 제목을 앞서 보여 준다. 끝나면 서버 값을 따른다 — 성공하면 응답으로 갱신된 상세, 실패하면 수정 전 제목.
  // 같은 화면이 다른 링크를 그리게 되면, 앞 링크에 보낸 제목을 이 링크에 보여 주지 않는다.
  const isSaving = isPending && variables?.linkId === linkDetail.linkId;
  const customTitle = isSaving
    ? (variables.customTitle ?? null)
    : linkDetail.customTitle;
  // 고친 제목이 있는 링크는 서버가 원본 제목을 주지 않는다.
  const originalTitle =
    linkDetail.customTitle === null ? linkDetail.title : null;
  const nextCustomTitle =
    draft === null ? customTitle : toCustomTitle(draft, originalTitle);

  const save = (nextTitle: string | null) => {
    // 제목을 고쳐 본 사용자에게는 제목 수정 도움말을 띄우지 않는다.
    markTitleEditHelpDone();
    const { linkId } = linkDetail;
    const saveId = Symbol();
    latestSaveIds.set(linkId, saveId);
    const isLatest = () => latestSaveIds.get(linkId) === saveId;
    const isSaved = updateTitle({
      linkId,
      customTitle: nextTitle,
    }).then(
      () => true,
      () => {
        show(
          snackbarPresets.failed("제목을 저장하지 못했어요", () => {
            // 그 뒤에 다른 제목을 저장했으면 지난 '다시 시도'로 덮지 않는다.
            if (isLatest()) save(nextTitle);
          }),
        );
        return false;
      },
    );
    return { isLatest, isSaved };
  };
  const discard = () => {
    isEditingRef.current = false;
    setDraft(null);
  };
  const finish = () => {
    if (!isEditingRef.current) return;
    discard();
    // 수정하는 동안 서버 제목이 바뀌었어도, 손대지 않은 예전 제목으로 덮지 않는다.
    if (draft === initialDraftRef.current || nextCustomTitle === customTitle) {
      return;
    }
    const previousTitle = customTitle;
    const { isLatest, isSaved } = save(nextCustomTitle);
    lastFinishedRef.current = {
      savedAt: Date.now(),
      offerUndo: async () => {
        if (!(await isSaved) || !isLatest()) return;
        show(
          snackbarPresets.undoable("제목을 바꿨어요", () => {
            if (isLatest()) save(previousTitle);
          }),
        );
      },
    };
  };

  return {
    customTitle,
    draft,
    placeholder:
      customTitle !== null
        ? "비우면 원래 제목으로 돌아가요"
        : linkDetail.title.trim() || EMPTY_TITLE_PLACEHOLDER,
    // 끝낸 뒤 늦게 온 입력 이벤트가 수정 상태를 되살리지 않게 한다.
    change: (value: string) => {
      if (isEditingRef.current) setDraft(value);
    },
    start: () => {
      // 저장 중에는 서버 값이 아직 예전 것이라, 그때 채운 입력칸은 바꾸지 않아도 바뀐 것으로 보인다.
      if (isEditingRef.current || isSaving) return;
      isEditingRef.current = true;
      initialDraftRef.current =
        customTitle ?? normalizeCustomTitle(linkDetail.title);
      setDraft(initialDraftRef.current);
    },
    finish,
    /** 시트·확인 창으로 이어지는 동작 — 저장만 하고, 그 위에 되돌리기 스낵바를 겹치지 않는다. */
    finishWithoutUndo: () => {
      finish();
      lastFinishedRef.current = null;
    },
    /** 화면을 떠난다 — 묻지 않고 저장한 뒤 되돌릴 수 있게 한다. */
    leave: () => {
      finish();
      const finished = lastFinishedRef.current;
      lastFinishedRef.current = null;
      if (finished && Date.now() - finished.savedAt < LEAVE_AFTER_SAVE_MS) {
        finished.offerUndo();
      }
    },
    discard,
  };
}
