import { act, render, screen } from "@testing-library/react-native";

import { AiSummarySection } from "./AiSummarySection";

const SUMMARY =
  "토스뱅크 인턴이 비회원 가입 전환율을 개선하는 과정에서 실험 설계와 가설 검증의 중요성을 배운 경험을 소개하는 글이에요.";
const NOW = Date.parse("2026-09-08T00:00:00.000Z");
const savedBefore = (ms: number) => new Date(NOW - ms).toISOString();
const JUST_SAVED = savedBefore(5_000);

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
});

afterEach(() => {
  jest.useRealTimers();
});

describe("AiSummarySection", () => {
  test("완료되면 접기 없이 요약 전체를 보여 준다", async () => {
    await render(
      <AiSummarySection
        status="SUCCESS"
        summary={SUMMARY}
        hasTitle
        savedAt={JUST_SAVED}
      />,
    );
    expect(screen.getByText("AI 요약으로 미리보기")).toBeOnTheScreen();
    expect(screen.getByText(SUMMARY)).toBeOnTheScreen();
    expect(screen.queryByRole("button")).toBeNull();
  });

  test("요약 중이고 제목이 아직 없으면 내용을 살펴보는 중이라고 알린다", async () => {
    await render(
      <AiSummarySection
        status="PENDING"
        summary={null}
        hasTitle={false}
        savedAt={JUST_SAVED}
      />,
    );
    expect(
      screen.getByRole("progressbar", { name: "링크 내용을 살펴보고 있어요" }),
    ).toBeOnTheScreen();
    expect(screen.queryByText("AI 요약으로 미리보기")).toBeNull();
  });

  test("요약 중이고 제목이 채워지면 핵심을 정리하는 중이라고 알린다", async () => {
    await render(
      <AiSummarySection
        status="PENDING"
        summary={null}
        hasTitle
        savedAt={JUST_SAVED}
      />,
    );
    expect(
      screen.getByRole("progressbar", { name: "핵심을 정리하고 있어요" }),
    ).toBeOnTheScreen();
  });

  test("저장 2분 뒤에도 요약 중이면 카드를 그리지 않는다", async () => {
    const { toJSON } = await render(
      <AiSummarySection
        status="PENDING"
        summary={null}
        hasTitle
        savedAt={savedBefore(120_000)}
      />,
    );
    expect(toJSON()).toBeNull();
  });

  test("보고 있던 중에 2분이 지나면 잠시 흐려진 뒤 사라진다", async () => {
    await render(
      <AiSummarySection
        status="PENDING"
        summary={null}
        hasTitle
        savedAt={savedBefore(119_000)}
      />,
    );
    await act(async () => {
      jest.advanceTimersByTime(1_000);
    });
    // 흐려지는 동안(300ms)은 아직 남아 있다.
    expect(screen.getByRole("progressbar")).toBeOnTheScreen();

    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  test("요약 중이던 카드가 완료되면 요약을 보여 준다", async () => {
    const { rerender } = await render(
      <AiSummarySection
        status="PENDING"
        summary={null}
        hasTitle
        savedAt={JUST_SAVED}
      />,
    );
    await rerender(
      <AiSummarySection
        status="SUCCESS"
        summary={SUMMARY}
        hasTitle
        savedAt={JUST_SAVED}
      />,
    );
    await act(async () => {
      jest.advanceTimersByTime(1_500);
    });
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByText(SUMMARY)).toBeOnTheScreen();
  });

  test("실패하면 아무것도 그리지 않는다", async () => {
    const { toJSON } = await render(
      <AiSummarySection
        status="FAILED"
        summary={null}
        hasTitle
        savedAt={JUST_SAVED}
      />,
    );
    expect(toJSON()).toBeNull();
  });

  test("완료여도 요약이 없으면(미지원) 그리지 않는다", async () => {
    const { toJSON } = await render(
      <AiSummarySection
        status="SUCCESS"
        summary={null}
        hasTitle
        savedAt={JUST_SAVED}
      />,
    );
    expect(toJSON()).toBeNull();
  });
});
