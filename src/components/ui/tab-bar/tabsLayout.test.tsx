// expo-router 는 src/app/ 하위 전체를 라우트로 스캔하므로 레이아웃 테스트는 app/ 밖에 둔다.
// expo-router 테스트 도구가 바꾸는 reanimated mock 대신 프로젝트 stub 을 쓴다(rootLayoutAuthGate 와 같은 이유).
jest.mock("react-native-reanimated/mock", () =>
  jest.requireActual("@/__mocks__/react-native-reanimated"),
);

import { act, screen, userEvent } from "@testing-library/react-native";
import { router } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import { Text } from "react-native";

import TabsLayout from "@/app/(tabs)/_layout";
import { HeaderBackButton } from "@/components/ui/header/HeaderBackButton";
import { SnackbarProvider } from "@/components/ui/snackbar/SnackbarProvider";

const routes = {
  "(tabs)/_layout": () => (
    <SnackbarProvider>
      <TabsLayout />
    </SnackbarProvider>
  ),
  "(tabs)/index": () => <Text>home</Text>,
  "(tabs)/archive": () => <Text>archive</Text>,
  "(tabs)/settings": () => <HeaderBackButton />,
};

const homeTab = () => screen.queryByRole("tab", { name: "홈" });

// 시안 461:10998 · 480:11589
describe("탭 레이아웃 — 설정의 탭 바", () => {
  test("설정에서는 숨기고 뒤로 가면 다시 보인다", async () => {
    await renderRouter(routes, { initialUrl: "/" });
    expect(homeTab()).toBeOnTheScreen();

    await act(async () => router.navigate("/settings"));
    expect(homeTab()).not.toBeOnTheScreen();

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "뒤로 가기" }));
    expect(screen.getByText("home")).toBeOnTheScreen();
    expect(homeTab()).toBeOnTheScreen();
  });

  test("설정을 주소로 바로 열어도 숨기고, 뒤로 가면 홈으로 간다", async () => {
    await renderRouter(routes, { initialUrl: "/settings" });
    expect(homeTab()).not.toBeOnTheScreen();

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "뒤로 가기" }));
    expect(screen.getByText("home")).toBeOnTheScreen();
    expect(homeTab()).toBeOnTheScreen();
  });

  test("보관함에서는 그대로 보인다", async () => {
    await renderRouter(routes, { initialUrl: "/archive" });
    expect(homeTab()).toBeOnTheScreen();
  });
});
