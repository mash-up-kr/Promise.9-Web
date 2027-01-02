// 공용 stub 은 ScrollView 를 제공하지 않는다 — RN ScrollView 와 구분되는 표식으로 대체한다.
jest.mock("react-native-gesture-handler", () => ({
  ScrollView: function GestureHandlerScrollView() {
    return null;
  },
}));

import { ScrollView } from "react-native";
import { ScrollView as GestureHandlerScrollView } from "react-native-gesture-handler";

import { FolderChipScrollView } from "./FolderChipScrollView";
import { FolderChipScrollView as AndroidFolderChipScrollView } from "./FolderChipScrollView.android";

test("Android 는 gorhom 시트의 팬 제스처에 가로채이지 않는 gesture-handler ScrollView 를 쓴다", () => {
  expect(AndroidFolderChipScrollView).toBe(GestureHandlerScrollView);
});

test("iOS·웹은 RN ScrollView 를 쓴다 — iOS 공유 익스텐션 번들에 gesture-handler 를 들이지 않는다", () => {
  expect(FolderChipScrollView).toBe(ScrollView);
});
