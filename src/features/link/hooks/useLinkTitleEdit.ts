import { useUpdateLinkMutation } from "@shared/entities/link/link.queries";
import type { LinkDetail } from "@shared/types/link.types";
import { useRef, useState } from "react";

import { useSnackbar } from "@/components/ui/snackbar/SnackbarProvider";
import { snackbarPresets } from "@/components/ui/snackbar/snackbar.presets";

import { EMPTY_TITLE_PLACEHOLDER } from "../components/TitleField";
import { normalizeCustomTitle, toCustomTitle } from "../link.utils";
import { markTitleEditHelpDone } from "../titleEditHelpStorage";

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
  const latestSaveRef = useRef(0);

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
    latestSaveRef.current += 1;
    const saveId = latestSaveRef.current;
    updateTitle({ linkId: linkDetail.linkId, customTitle: nextTitle }).catch(
      () =>
        show(
          snackbarPresets.failed("제목을 저장하지 못했어요", () => {
            // 그 뒤에 다른 제목을 저장했으면 지난 '다시 시도'로 덮지 않는다.
            if (saveId === latestSaveRef.current) save(nextTitle);
          }),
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
      // 저장 중에는 서버 값이 아직 예전 것이라, 그때 채운 입력칸은 바꾸지 않아도 바뀐 것으로 보인다.
      if (isEditingRef.current || isSaving) return;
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
