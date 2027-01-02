import type { LinkPreview } from "@shared/types/link.types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
} from "@testing-library/react-native";
import { type ReactNode, useState } from "react";

// LinkPreviewCard → useQuery → apiClient 로드 시 client.ts throw → 통째로 목.
jest.mock("@shared/api", () => ({ apiClient: { get: jest.fn() } }));

import { LinkPreviewCard } from "./LinkPreviewCard";

const { apiClient } = jest.requireMock("@shared/api") as {
  apiClient: { get: jest.Mock };
};

const preview: LinkPreview = {
  title: "프리뷰 제목",
  source: "toss.tech",
  thumbnailUrl: "https://img.test/og.png",
};

// 서버 envelope { success, data } 를 흉내낸다.
function mockPreviewOnce(data: LinkPreview) {
  apiClient.get.mockResolvedValueOnce({ data: { success: true, data } });
}

function wrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

const renderCard = (url: string) =>
  render(<LinkPreviewCard url={url} />, { wrapper: wrapper() });

// 고친 제목은 상위(저장 시트 폼)가 들고 있다 — 테스트도 상태를 가진 상위로 감싼다.
function EditableCard({ url }: { url: string }) {
  const [customTitle, setCustomTitle] = useState<string | null>(null);
  return (
    <LinkPreviewCard
      url={url}
      customTitle={customTitle}
      onChangeCustomTitle={setCustomTitle}
    />
  );
}

const renderEditableCard = (url: string) =>
  render(<EditableCard url={url} />, { wrapper: wrapper() });

async function press(
  element: Parameters<ReturnType<typeof userEvent.setup>["press"]>[0],
) {
  await userEvent.setup().press(element);
}

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

describe("LinkPreviewCard", () => {
  test("url 이 비어 있으면 아무것도 렌더하지 않는다", async () => {
    await renderCard("");
    expect(screen.queryByTestId("link-preview-card")).toBeNull();
    expect(apiClient.get).not.toHaveBeenCalled();
  });

  test("로딩 중엔 스켈레톤", async () => {
    apiClient.get.mockReturnValue(new Promise(() => {}));
    await renderCard("https://bucketplace.com/x");
    expect(screen.getByTestId("link-preview-skeleton")).toBeOnTheScreen();
  });

  test("5초 경과 시 스켈레톤 해제·도메인 폴백", async () => {
    jest.useFakeTimers();
    apiClient.get.mockReturnValue(new Promise(() => {}));
    await renderCard("https://bucketplace.com/x");
    expect(screen.getByTestId("link-preview-skeleton")).toBeOnTheScreen();

    await act(() => {
      jest.advanceTimersByTime(5000);
    });

    expect(screen.queryByTestId("link-preview-skeleton")).toBeNull();
    expect(screen.getByText("bucketplace.com")).toBeOnTheScreen();
  });

  test("title null 이면 도메인, 도메인도 없으면 안내 문구", async () => {
    mockPreviewOnce({
      title: null,
      source: "bucketplace.com",
      thumbnailUrl: null,
    });
    await renderCard("https://bucketplace.com/x");
    expect(await screen.findByText("bucketplace.com")).toBeOnTheScreen();
  });

  // 서버 미리보기는 http(s) 만 지원한다 — 앱 전용 스킴 등은 요청 없이 바로 기본 카드.
  test("http(s) 가 아닌 링크는 미리보기를 요청하지 않고 주소를 제목으로 보여준다", async () => {
    await renderCard("nmap://place?id=123");
    expect(screen.getByText("nmap://place?id=123")).toBeOnTheScreen();
    expect(screen.getByTestId("link-preview-placeholder")).toBeOnTheScreen();
    expect(screen.queryByTestId("link-preview-skeleton")).toBeNull();
    expect(apiClient.get).not.toHaveBeenCalled();
  });

  test("조회 실패 시 도메인 폴백 + 대체 썸네일", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    apiClient.get.mockRejectedValueOnce(new Error("500"));
    await renderCard("https://bucketplace.com/x");
    expect(await screen.findByText("bucketplace.com")).toBeOnTheScreen();
    expect(screen.getByTestId("link-preview-placeholder")).toBeOnTheScreen();
  });

  test("썸네일이 있으면 대체 썸네일 대신 이미지를 렌더한다", async () => {
    mockPreviewOnce(preview);
    await renderCard("https://toss.tech/x");
    expect(
      await screen.findByTestId("link-preview-thumbnail"),
    ).toBeOnTheScreen();
    expect(screen.getByText("프리뷰 제목")).toBeOnTheScreen();
    expect(screen.queryByTestId("link-preview-placeholder")).toBeNull();
  });

  test("썸네일이 없으면 저장 후 목록과 같은 캐릭터 그림을 렌더한다", async () => {
    mockPreviewOnce({ ...preview, thumbnailUrl: null });
    await renderCard("https://toss.tech/x");
    expect(
      await screen.findByTestId("link-preview-placeholder"),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("link-preview-fallback-image")).toHaveProp(
      "source",
      require("@/assets/images/no-thumbnail.png"),
    );
    expect(screen.queryByTestId("link-preview-thumbnail")).toBeNull();
  });

  // 상위(CreateLinkSheet)가 다른 요소와 하나의 카드로 합쳐 보여줄 때 셸(rounded·배경)을 생략한다.
  test("isBare 이면 셸 없이 내용만 렌더한다", async () => {
    mockPreviewOnce(preview);
    await render(<LinkPreviewCard url="https://toss.tech/x" isBare />, {
      wrapper: wrapper(),
    });
    expect(await screen.findByText("프리뷰 제목")).toBeOnTheScreen();
    expect(screen.queryByTestId("link-preview-card")).toBeNull();
  });

  describe("제목 수정", () => {
    test("제목 수정을 켜지 않으면 연필 버튼이 없다", async () => {
      mockPreviewOnce(preview);
      await renderCard("https://toss.tech/x");
      await screen.findByText("프리뷰 제목");
      expect(screen.queryByRole("button", { name: "제목 수정" })).toBeNull();
    });

    test("불러오는 중에는 연필 버튼을 숨긴다", async () => {
      apiClient.get.mockReturnValue(new Promise(() => {}));
      await renderEditableCard("https://toss.tech/x");
      expect(screen.getByTestId("link-preview-skeleton")).toBeOnTheScreen();
      expect(screen.queryByRole("button", { name: "제목 수정" })).toBeNull();
    });

    test("연필을 누르면 원본 제목이 채워진 입력칸과 완료 버튼이 보인다", async () => {
      mockPreviewOnce(preview);
      await renderEditableCard("https://toss.tech/x");
      await press(await screen.findByRole("button", { name: "제목 수정" }));

      expect(screen.getByText("제목 수정")).toBeOnTheScreen();
      const input = screen.getByDisplayValue("프리뷰 제목");
      expect(input).toHaveProp("returnKeyType", "done");
      expect(input).toHaveProp("maxLength", 512);
      expect(
        screen.getByRole("button", { name: "제목 수정 완료" }),
      ).toBeOnTheScreen();
    });

    // 512자를 넘는 원본을 그대로 채우면 조금만 고쳐도 서버가 거부하는 값이 된다.
    test("원본 제목이 512자를 넘으면 512자로 잘라 채운다", async () => {
      mockPreviewOnce({ ...preview, title: "가".repeat(600) });
      await renderEditableCard("https://toss.tech/x");
      await press(await screen.findByRole("button", { name: "제목 수정" }));
      expect(screen.getByDisplayValue("가".repeat(512))).toBeOnTheScreen();
    });

    // 저장 때와 같은 규칙으로 채워야 손대지 않고 끝냈을 때 원본 제목(null)이 유지된다.
    test("원본 제목의 앞 줄바꿈·공백은 빼고 채운다", async () => {
      mockPreviewOnce({ ...preview, title: `\r\n ${"가".repeat(600)}` });
      await renderEditableCard("https://toss.tech/x");
      await press(await screen.findByRole("button", { name: "제목 수정" }));
      expect(screen.getByDisplayValue("가".repeat(512))).toBeOnTheScreen();
    });

    test("제목 글자를 눌러도 수정 상태가 된다", async () => {
      mockPreviewOnce(preview);
      await renderEditableCard("https://toss.tech/x");
      await press(await screen.findByText("프리뷰 제목"));
      expect(screen.getByDisplayValue("프리뷰 제목")).toBeOnTheScreen();
    });

    test("고친 뒤 완료를 누르면 수정 상태를 닫고 고친 제목을 보여준다", async () => {
      mockPreviewOnce(preview);
      await renderEditableCard("https://toss.tech/x");
      await press(await screen.findByRole("button", { name: "제목 수정" }));
      await fireEvent.changeText(
        screen.getByDisplayValue("프리뷰 제목"),
        "다시 읽을 글",
      );
      await press(screen.getByRole("button", { name: "제목 수정 완료" }));

      expect(screen.queryByDisplayValue("다시 읽을 글")).toBeNull();
      expect(screen.getByText("다시 읽을 글")).toBeOnTheScreen();
      expect(
        screen.getByRole("button", { name: "제목 수정" }),
      ).toBeOnTheScreen();
    });

    test("키보드 완료(return)나 포커스 해제로도 수정 상태를 닫는다", async () => {
      mockPreviewOnce(preview);
      await renderEditableCard("https://toss.tech/x");
      await press(await screen.findByRole("button", { name: "제목 수정" }));
      await fireEvent(screen.getByDisplayValue("프리뷰 제목"), "submitEditing");
      expect(screen.queryByDisplayValue("프리뷰 제목")).toBeNull();

      await press(screen.getByRole("button", { name: "제목 수정" }));
      await fireEvent(screen.getByDisplayValue("프리뷰 제목"), "blur");
      expect(screen.queryByDisplayValue("프리뷰 제목")).toBeNull();
    });

    // 비우면 원본 제목이 쓰인다는 규칙을 화면으로 보여 준다(G-4).
    test("제목을 다 지우면 원본 제목을 흐린 안내로 보여 주고, 끝내면 원본 제목으로 돌아간다", async () => {
      mockPreviewOnce(preview);
      await renderEditableCard("https://toss.tech/x");
      await press(await screen.findByRole("button", { name: "제목 수정" }));
      await fireEvent.changeText(screen.getByDisplayValue("프리뷰 제목"), "");

      expect(screen.getByPlaceholderText("프리뷰 제목")).toHaveProp(
        "value",
        "",
      );

      await press(screen.getByRole("button", { name: "제목 수정 완료" }));
      expect(screen.getByText("프리뷰 제목")).toBeOnTheScreen();
    });

    // 도메인은 제목이 아니라 채워 두면 지우고 다시 써야 한다(G-6).
    test("제목을 못 가져왔으면 빈 입력칸에 '제목을 직접 적어보세요'를 보여 준다", async () => {
      jest.spyOn(console, "error").mockImplementation(() => {});
      apiClient.get.mockRejectedValueOnce(new Error("500"));
      await renderEditableCard("https://bucketplace.com/x");
      await screen.findByText("bucketplace.com");
      await press(screen.getByRole("button", { name: "제목 수정" }));

      expect(screen.getByPlaceholderText("제목을 직접 적어보세요")).toHaveProp(
        "value",
        "",
      );
    });

    test("수정 중에 제목이 늦게 도착해도 입력한 글자를 덮어쓰지 않는다", async () => {
      jest.useFakeTimers();
      let resolvePreview: (value: unknown) => void = () => {};
      apiClient.get.mockReturnValueOnce(
        new Promise((resolve) => {
          resolvePreview = resolve;
        }),
      );
      await renderEditableCard("https://bucketplace.com/x");
      await act(() => {
        jest.advanceTimersByTime(5000);
      });
      await press(screen.getByRole("button", { name: "제목 수정" }));
      await fireEvent.changeText(
        screen.getByPlaceholderText("제목을 직접 적어보세요"),
        "내 제목",
      );

      await act(async () => {
        resolvePreview({ data: { success: true, data: preview } });
      });

      expect(screen.getByDisplayValue("내 제목")).toBeOnTheScreen();
    });
  });
});
