// Android 에선 gorhom 시트의 팬 제스처가 활성화되면 gesture-handler 가 RN ScrollView 의 터치를 취소한다.
// https://gorhom.dev/react-native-bottom-sheet/troubleshooting
export { ScrollView as FolderChipScrollView } from "react-native-gesture-handler";
