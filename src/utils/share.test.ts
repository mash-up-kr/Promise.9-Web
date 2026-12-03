const mockPlatform = { isWeb: false };
jest.mock("@/constants/platform.constants", () => ({
  isShareExtension: jest.requireActual("@/constants/platform.constants")
    .isShareExtension,
  get isWeb() {
    return mockPlatform.isWeb;
  },
  get isIOS() {
    return !mockPlatform.isWeb;
  },
  isAndroid: false,
  isServer: false,
}));

const mockSetString = jest.fn();
jest.mock("expo-clipboard", () => ({
  setStringAsync: (...args: unknown[]) => mockSetString(...args),
}));

import { Share } from "react-native";

import { copyToClipboard, shareUrl } from "./share";

// react-native 를 통째로 목하면 expo 내부(Platform.select)가 깨져 Share 만 스파이한다.
const mockShare = jest.spyOn(Share, "share");

const url = "https://toss.tech/article/50893";

describe("shareUrl (네이티브)", () => {
  beforeEach(() => {
    mockPlatform.isWeb = false;
    mockShare.mockReset().mockResolvedValue({ action: "sharedAction" });
    mockSetString.mockReset().mockResolvedValue(true);
  });

  it("OS 공유 시트를 연다", async () => {
    await expect(shareUrl(url)).resolves.toBe("shared");
    expect(mockShare).toHaveBeenCalledWith({ message: url });
    expect(mockSetString).not.toHaveBeenCalled();
  });

  it("본문을 주면 URL 앞 줄에 붙여 공유한다", async () => {
    await shareUrl(url, "디자인");
    expect(mockShare).toHaveBeenCalledWith({ message: `디자인\n${url}` });
  });

  it("공유가 실패하면 클립보드에 복사한다", async () => {
    mockShare.mockRejectedValue(new Error("no activity"));

    await expect(shareUrl(url)).resolves.toBe("copied");
    expect(mockSetString).toHaveBeenCalledWith(url);
  });

  it("공유도 복사도 실패하면 복사 실패를 돌려준다", async () => {
    mockShare.mockRejectedValue(new Error("no activity"));
    mockSetString.mockResolvedValue(false);

    await expect(shareUrl(url)).resolves.toBe("copy-failed");
  });

  it("주소를 아직 받는 중이면 받은 뒤 공유한다", async () => {
    await expect(shareUrl(Promise.resolve(url))).resolves.toBe("shared");
    expect(mockShare).toHaveBeenCalledWith({ message: url });
  });
});

describe("shareUrl (웹)", () => {
  const webShare = jest.fn();

  beforeEach(() => {
    mockPlatform.isWeb = true;
    mockShare.mockReset();
    mockSetString.mockReset().mockResolvedValue(true);
    webShare.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(globalThis, "navigator", {
      value: { share: webShare },
      configurable: true,
      writable: true,
    });
  });

  it("navigator.share 로 공유한다", async () => {
    await expect(shareUrl(url)).resolves.toBe("shared");
    expect(webShare).toHaveBeenCalledWith({ url });
  });

  it("본문을 주면 text 로 함께 넘긴다", async () => {
    await shareUrl(url, "디자인");
    expect(webShare).toHaveBeenCalledWith({ url, text: "디자인" });
  });

  it("navigator.share 가 없으면 클립보드에 복사한다", async () => {
    Object.defineProperty(globalThis, "navigator", {
      value: {},
      configurable: true,
      writable: true,
    });

    await expect(shareUrl(url)).resolves.toBe("copied");
    expect(mockSetString).toHaveBeenCalledWith(url);
  });

  // 사용자가 공유 시트를 닫은 것뿐이라 복사로 되돌리면 안 된다.
  it("사용자가 공유를 취소하면 복사하지 않는다", async () => {
    const abort = new Error("cancelled");
    abort.name = "AbortError";
    webShare.mockRejectedValue(abort);

    await expect(shareUrl(url)).resolves.toBe("shared");
    expect(mockSetString).not.toHaveBeenCalled();
  });
});

describe("copyToClipboard (웹)", () => {
  const writeText = jest.fn();
  const write = jest.fn();
  let written: Blob | undefined;

  beforeEach(() => {
    mockPlatform.isWeb = true;
    mockSetString.mockReset().mockResolvedValue(true);
    writeText.mockReset().mockResolvedValue(undefined);
    written = undefined;
    write.mockReset().mockImplementation(async ([item]) => {
      written = await item.data["text/plain"];
    });
    Object.defineProperty(globalThis, "navigator", {
      value: { clipboard: { writeText, write } },
      configurable: true,
      writable: true,
    });
    Object.assign(globalThis, {
      ClipboardItem: class {
        constructor(readonly data: Record<string, Promise<Blob>>) {}
      },
      Blob: jest.requireActual("buffer").Blob,
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, "ClipboardItem");
  });

  // expo-clipboard 의 웹 대체 복사는 실패해도 true 를 돌려준다.
  it("클립보드 쓰기가 막히면 실패를 돌려준다", async () => {
    writeText.mockRejectedValue(new Error("NotAllowedError"));

    await expect(copyToClipboard(url)).resolves.toBe(false);
    expect(mockSetString).not.toHaveBeenCalled();
  });

  it("클립보드에 쓰면 성공을 돌려준다", async () => {
    await expect(copyToClipboard(url)).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith(url);
  });

  // 사파리 26 이하는 요청 응답 뒤의 클립보드 쓰기를 막는다.
  it("주소를 받기 전에 쓰기를 예약하고 받은 주소로 채운다", async () => {
    let resolveUrl: (value: string) => void = () => {};
    const copying = copyToClipboard(
      new Promise<string>((resolve) => {
        resolveUrl = resolve;
      }),
    );

    expect(write).toHaveBeenCalledTimes(1);
    resolveUrl(url);

    await expect(copying).resolves.toBe(true);
    expect(await written?.text()).toBe(url);
  });

  it("예약한 쓰기가 막히면 실패를 돌려준다", async () => {
    write.mockRejectedValue(new Error("NotAllowedError"));

    await expect(copyToClipboard(Promise.resolve(url))).resolves.toBe(false);
  });

  it("주소를 받지 못하면 그 오류로 실패한다", async () => {
    const error = new Error("network");

    await expect(copyToClipboard(Promise.reject(error))).rejects.toBe(error);
  });

  it("shareUrl 은 주소를 받는 중이면 공유 대신 복사를 예약한다", async () => {
    const share = jest.fn();
    Object.assign(globalThis.navigator, { share });

    await expect(shareUrl(Promise.resolve(url))).resolves.toBe("copied");
    expect(share).not.toHaveBeenCalled();
    expect(write).toHaveBeenCalledTimes(1);
  });
});
