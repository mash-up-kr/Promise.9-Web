import {
  InlineNotice,
  type InlineNoticeProps,
} from "@promise9/ui/inline-notice/InlineNotice";
import { useState } from "react";
import { View } from "react-native";
import { useTrackClick } from "@/hooks/useTrackClick";
import { useTrackImpression } from "@/hooks/useTrackImpression";

// AsyncStorage 는 비동기라 닫은 안내가 잠깐 보인다 — 웹에서만 그리므로 localStorage 를 바로 읽는다.
function readDismissed(storageKey: string): boolean {
  try {
    return localStorage.getItem(storageKey) === "true";
  } catch (error) {
    console.error(`[${storageKey}] 닫기 기록 조회 실패`, error);
    return false;
  }
}

function saveDismissed(storageKey: string) {
  try {
    localStorage.setItem(storageKey, "true");
  } catch (error) {
    console.error(`[${storageKey}] 닫기 기록 저장 실패`, error);
  }
}

interface DismissibleNoticeProps
  extends Pick<InlineNoticeProps, "message" | "isStackedWhenNarrow"> {
  /** 닫은 기록을 남기는 localStorage 키 — 안내마다 달라야 한다. */
  storageKey: string;
  /** 액션·닫기 버튼의 이용 통계 라벨. */
  trackingLabels: { action: string; dismiss: string };
  description: string;
  action: NonNullable<InlineNoticeProps["action"]>;
  /** 바깥 여백 — 안내가 없을 때 빈자리가 남지 않게 감싸지 않고 넘긴다. */
  className?: string;
}

/** 닫으면 그 브라우저에서 다시 뜨지 않는 안내. localStorage 를 쓰므로 웹에서만 그린다. */
export function DismissibleNotice({
  storageKey,
  trackingLabels,
  message,
  description,
  action,
  isStackedWhenNarrow,
  className = "",
}: DismissibleNoticeProps) {
  const [isDismissed, setIsDismissed] = useState(() =>
    readDismissed(storageKey),
  );
  const trackAction = useTrackClick(trackingLabels.action);
  const trackDismiss = useTrackClick(trackingLabels.dismiss);
  // InlineNotice 의 버튼에는 ref 를 걸 수 없어 안내 전체의 노출로 잰다. 웹 관찰기는 요소마다
  // 라벨 하나만 기억해서, 두 라벨을 바깥(여백 포함)과 안쪽(안내) View 에 나눠 건다.
  const actionImpressionRef = useTrackImpression(trackingLabels.action);
  const dismissImpressionRef = useTrackImpression(trackingLabels.dismiss);
  if (isDismissed) return null;

  return (
    <View ref={actionImpressionRef} className={`px-5 ${className}`}>
      <View ref={dismissImpressionRef}>
        <InlineNotice
          message={message}
          description={description}
          isStackedWhenNarrow={isStackedWhenNarrow}
          action={{
            label: action.label,
            onPress: () => {
              trackAction();
              action.onPress();
            },
          }}
          onDismiss={() => {
            trackDismiss();
            saveDismissed(storageKey);
            setIsDismissed(true);
          }}
        />
      </View>
    </View>
  );
}
