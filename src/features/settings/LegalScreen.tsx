import { Stack } from "expo-router";
import { ScrollView, View } from "react-native";
import { Header } from "@/components/ui/header/Header";
import { HeaderBackButton } from "@/components/ui/header/HeaderBackButton";
import { COLOR_TEXT_NORMAL, Markdown } from "@/components/ui/markdown/Markdown";
import { useScreenBottomPadding } from "@/hooks/useScreenBottomPadding";

import { LEGAL_CONTENT } from "./legal/legal.content";
import type { LegalKind } from "./legal/legal.types";

// 시안(1:2436 · 1:2469): 조항 사이 24 — 단락·목록 끝 여백을 12 로 맞추고 조항 제목 위에 12 를 둔다.
// 목록은 마지막 항목 여백 8 이 더해지므로 4 만 준다.
const LEGAL_STYLE = {
  heading2: { marginTop: 12 },
  bullet_list: { marginBottom: 4 },
  ordered_list: { marginBottom: 4 },
};
// 시안: 약관 머리 단락(시행일·서비스명 등)만 text-normal 로 그린다. 방침은 본문색 그대로.
const TERMS_PREAMBLE_STYLE = {
  ...LEGAL_STYLE,
  body: { color: COLOR_TEXT_NORMAL },
};

export interface LegalScreenProps {
  kind: LegalKind;
}

export function LegalScreen({ kind }: LegalScreenProps) {
  const bottomPadding = useScreenBottomPadding();
  const { title, markdown } = LEGAL_CONTENT[kind];
  // 첫 조항 제목 앞까지가 머리 단락 — 그 아래에 구분선을 긋는다(시안 1:2436 · 1:2469).
  const firstClauseIndex = markdown.indexOf("\n## ");
  const preamble = markdown.slice(0, firstClauseIndex);
  const clauses = markdown.slice(firstClauseIndex + 1);

  return (
    <View className="flex-1 bg-background-base">
      {/* 화면이 자체 헤더를 렌더하므로 네이티브 스택 헤더는 숨긴다(다른 상세 화면 선례). */}
      <Stack.Screen options={{ headerShown: false }} />
      <Header title={title} left={<HeaderBackButton />} />
      <ScrollView showsVerticalScrollIndicator={false}>
        <View className="px-5 pt-5" style={{ paddingBottom: bottomPadding }}>
          <Markdown
            style={kind === "terms" ? TERMS_PREAMBLE_STYLE : LEGAL_STYLE}
          >
            {preamble}
          </Markdown>
          {/* 머리 단락 끝·조항 제목 위 여백 12 씩을 더해 시안의 위 20 · 아래 24 가 된다. */}
          <View
            testID="legal-preamble-divider"
            className="mt-2 mb-3 h-px bg-border-divider"
          />
          <Markdown style={LEGAL_STYLE}>{clauses}</Markdown>
        </View>
      </ScrollView>
    </View>
  );
}
