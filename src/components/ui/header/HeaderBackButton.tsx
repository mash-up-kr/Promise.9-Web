import { type Href, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";

import {
  IconButton,
  type IconButtonProps,
} from "@/components/ui/icon-button/IconButton";
import { ROUTES } from "@/constants/routes.constants";

interface HeaderBackButtonProps {
  /** 돌아갈 히스토리가 없을 때 갈 곳. 기본은 홈. */
  fallbackHref?: Href;
  tone?: IconButtonProps["tone"];
}

export function HeaderBackButton({
  fallbackHref = ROUTES.HOME,
  tone,
}: HeaderBackButtonProps) {
  const router = useRouter();

  // 딥링크·웹 직접 진입은 돌아갈 히스토리가 없어 대체 목적지로 이동한다
  const handlePress = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace(fallbackHref);
  };

  return (
    <IconButton
      iconNode={ChevronLeft}
      accessibilityLabel="뒤로 가기"
      tone={tone}
      onPress={handlePress}
    />
  );
}
