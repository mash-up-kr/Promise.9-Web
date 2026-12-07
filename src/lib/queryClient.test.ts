import { clearAccountQueries, createQueryClient } from "./queryClient";

// 앱과 공유 익스텐션이 각자 인스턴스를 만들되 기본값은 갈라지지 않아야 한다.
it("기본 쿼리 옵션은 재시도 1회", () => {
  const queries = createQueryClient().getDefaultOptions().queries;

  expect(queries?.retry).toBe(1);
});

// 공유 익스텐션(별도 프로세스)·크롬 익스텐션(별도 탭)·다른 기기에서 저장한 링크는 앱이
// 다시 포커스될 때만 알 수 있다 — react-query 기본값(포커스 재조회)을 끄지 않는다.
it("포커스 복귀 시 재조회를 끄지 않는다", () => {
  const queries = createQueryClient().getDefaultOptions().queries;

  expect(queries?.refetchOnWindowFocus).not.toBe(false);
});

// 다음 로그인이 다른 계정일 수 있다 — 표시하지 않은 쿼리는 새로 생긴 계정 키여도 지운다.
describe("clearAccountQueries", () => {
  it("keepOnSignOut 으로 표시한 쿼리만 남기고 나머지와 뮤테이션 기록을 지운다", async () => {
    const client = createQueryClient();
    await client.prefetchQuery({
      queryKey: ["device"],
      queryFn: () => "kept",
      meta: { keepOnSignOut: true },
    });
    await client.prefetchQuery({ queryKey: ["link"], queryFn: () => "gone" });
    client.setQueryData(["new-account-key"], "gone");
    client.getMutationCache().build(client, { mutationKey: ["save"] });

    clearAccountQueries(client);

    expect(client.getQueryData(["device"])).toBe("kept");
    expect(client.getQueryData(["link"])).toBeUndefined();
    expect(client.getQueryData(["new-account-key"])).toBeUndefined();
    expect(client.getMutationCache().getAll()).toHaveLength(0);
  });
});
