import { fireEvent, render, screen } from "@testing-library/react-native";

const mockPlatform = { isAndroid: false };
jest.mock("@/constants/platform.constants", () => ({
  get isAndroid() {
    return mockPlatform.isAndroid;
  },
}));

import { UrlInput } from "./UrlInput";

const URL = "https://www.bucketplace.com/post/2025-11";

const layoutOf = (width: number) => ({
  nativeEvent: { layout: { x: 0, y: 0, width, height: 20 } },
});

async function renderUrlInput({
  fieldWidth,
  textWidth,
}: {
  fieldWidth: number;
  textWidth: number;
}) {
  await render(<UrlInput value={URL} />);
  await fireEvent(
    screen.getByTestId("url-input-field"),
    "layout",
    layoutOf(fieldWidth),
  );
  await fireEvent(
    screen.getByTestId("url-input-measure", { includeHiddenElements: true }),
    "layout",
    layoutOf(textWidth),
  );
}

const queryFade = () =>
  screen.queryByTestId("url-input-fade", { includeHiddenElements: true });

describe("UrlInput", () => {
  afterEach(() => {
    mockPlatform.isAndroid = false;
  });

  test("주소가 칸보다 길면 오른쪽 끝을 흐린다", async () => {
    await renderUrlInput({ fieldWidth: 200, textWidth: 300 });
    expect(queryFade()).not.toBeNull();
  });

  test("주소가 칸에 다 들어가면 흐리지 않는다", async () => {
    await renderUrlInput({ fieldWidth: 200, textWidth: 190 });
    expect(queryFade()).toBeNull();
  });

  // 입력칸이 다시 만들어지면 누른 순간 포커스(키보드)를 잃는다.
  test("포커스 중에는 입력칸을 그대로 둔 채 흐림만 끄고, 벗어나면 다시 켠다", async () => {
    await renderUrlInput({ fieldWidth: 200, textWidth: 300 });
    const input = screen.getByDisplayValue(URL);

    await fireEvent(input, "focus");
    expect(queryFade()).toBeNull();
    expect(screen.getByDisplayValue(URL) === input).toBe(true);

    await fireEvent(input, "blur");
    expect(queryFade()).not.toBeNull();
  });

  // Android 는 포커스를 벗어나도 끝까지 스크롤된 채라, 그대로 두면 주소의 앞이 아니라 마지막 글자가 흐려진다.
  test("Android 는 포커스가 없을 때만 커서를 맨 앞에 둬 주소의 처음을 보여 준다", async () => {
    mockPlatform.isAndroid = true;
    await render(<UrlInput value={URL} />);
    const input = screen.getByDisplayValue(URL);
    expect(input).toHaveProp("selection", { start: 0, end: 0 });

    await fireEvent(input, "focus");
    expect(input.props.selection).toBeUndefined();
  });
});
