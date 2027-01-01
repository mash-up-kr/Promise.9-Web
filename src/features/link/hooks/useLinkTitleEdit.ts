import { useUpdateLinkMutation } from "@shared/entities/link/link.queries";
import type { LinkDetail } from "@shared/types/link.types";
import { useRef, useState } from "react";

import { useSnackbar } from "@/components/ui/snackbar/SnackbarProvider";
import { snackbarPresets } from "@/components/ui/snackbar/snackbar.presets";

import { EMPTY_TITLE_PLACEHOLDER } from "../components/TitleField";
import { normalizeCustomTitle, toCustomTitle } from "../link.utils";

/** 링크 상세의 제목 수정 — 끝내면 바로 저장하고(시안 ⑤), 바꾼 게 없으면 요청하지 않는다. */
export function useLinkTitleEdit(linkDetail: LinkDetail) {
  const { show } = useSnackbar();
  const {
    mutateAsync: updateTitle,
    variables,
    isPending,
    isSuccess,
  } = useUpdateLinkMutation();
  // null 이면 읽기 상태.
  const [draft, setDraft] = useState<string | null>(null);
  // 완료(return)와 blur 가 한 번에 와도 한 번만 끝낸다.
  const isEditingRef = useRef(false);

  // 보낸 제목을 응답 전부터 보여 준다 — 실패하면 서버 값(수정 전 제목)으로 돌아간다.
  const isSentTitleShown =
    (isPending || isSuccess) && variables?.linkId === linkDetail.linkId;
  const customTitle = isSentTitleShown
    ? (variables.customTitle ?? null)
    : linkDetail.customTitle;
  // 고친 제목이 있는 링크는 서버가 원본 제목을 주지 않는다.
  const originalTitle =
    linkDetail.customTitle === null ? linkDetail.title : null;
  const nextCustomTitle =
    draft === null ? customTitle : toCustomTitle(draft, originalTitle);

  const save = (nextTitle: string | null) => {
    updateTitle({ linkId: linkDetail.linkId, customTitle: nextTitle }).catch(
      () =>
        show(
          snackbarPresets.failed("제목을 저장하지 못했어요", () =>
            save(nextTitle),
          ),
        ),
    );
  };
  const discard = () => {
    isEditingRef.current = false;
    setDraft(null);
  };

  return {
    customTitle,
    draft,
    placeholder:
      customTitle !== null
        ? "비우면 원래 제목으로 돌아가요"
        : linkDetail.title.trim() || EMPTY_TITLE_PLACEHOLDER,
    isDirty: nextCustomTitle !== customTitle,
    // 끝낸 뒤 늦게 온 입력 이벤트가 수정 상태를 되살리지 않게 한다.
    change: (value: string) => {
      if (isEditingRef.current) setDraft(value);
    },
    start: () => {
      if (isEditingRef.current) return;
      isEditingRef.current = true;
      setDraft(customTitle ?? normalizeCustomTitle(linkDetail.title));
    },
    finish: () => {
      if (!isEditingRef.current) return;
      discard();
      if (nextCustomTitle !== customTitle) save(nextCustomTitle);
    },
    discard,
  };
}
