import { BottomSheetView } from "@gorhom/bottom-sheet";
import { Text } from "@promise9/ui/text/Text";
import type { PropsWithChildren, ReactNode } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { BottomSheet } from "@/components/ui/bottom-sheet/BottomSheet";
import { Dialog } from "@/components/ui/dialog/Dialog";
import { useScreenBottomPadding } from "@/hooks/useScreenBottomPadding";

export interface GuideSheetBodyProps extends PropsWithChildren {
  illustration?: ReactNode;
  title: string;
  description: string;
}

// 시안 Sheet Container 의 Content(그림·제목·설명) + Footer(세로 버튼 묶음). children 은 버튼이다.
function GuideSheetBody({
  illustration,
  title,
  description,
  children,
  paddingBottom,
}: GuideSheetBodyProps & { paddingBottom: number }) {
  return (
    <>
      <View className="items-center gap-3 px-5 py-8">
        {illustration}
        <View className="items-center gap-1.5">
          <Text variant="heading-2" className="text-center text-text-strong">
            {title}
          </Text>
          <Text
            variant="body-2-reading"
            className="text-center text-text-alternative"
          >
            {description}
          </Text>
        </View>
      </View>
      <View className="gap-2 px-5 pt-3" style={{ paddingBottom }}>
        {children}
      </View>
    </>
  );
}

export interface GuideSheetProps extends GuideSheetBodyProps {
  onClose: () => void;
}

/** 그림·제목·설명·버튼으로 된 안내 바텀시트(앱 유도·로그인 안내). */
export function GuideSheet({ onClose, ...body }: GuideSheetProps) {
  const paddingBottom = useScreenBottomPadding();
  return (
    <BottomSheet onClose={onClose}>
      <BottomSheetView>
        <GuideSheetBody {...body} paddingBottom={paddingBottom} />
      </BottomSheetView>
    </BottomSheet>
  );
}

const MODAL_FOOTER_BOTTOM = 32;

/** 데스크톱 웹: 같은 내용을 가운데 모달로(핸들 없음·모서리 24). 배경을 누르면 닫힌다. */
export function GuideModal({ onClose, ...body }: GuideSheetProps) {
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <Dialog>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="닫기"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
          className="bg-opacity-black-70"
        />
        <View
          accessibilityViewIsModal
          className="w-[375px] max-w-full overflow-hidden rounded-3xl bg-gray-900"
        >
          <GuideSheetBody {...body} paddingBottom={MODAL_FOOTER_BOTTOM} />
        </View>
      </Dialog>
    </Modal>
  );
}
