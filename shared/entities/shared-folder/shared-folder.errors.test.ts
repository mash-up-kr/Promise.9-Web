// client.ts(env 필수)를 끌어오지 않도록 errors 모듈만 실제 구현으로 쓴다.
import { ApiError } from "@shared/api/errors";
import type { AxiosResponse } from "axios";

import {
  isSharedFolderUnavailableError,
  SHARED_FOLDER_ERROR_CODE,
} from "./shared-folder.errors";

const apiError = (status: number, errorCode: number) =>
  new ApiError({
    status,
    data: {
      success: false,
      error: {
        code: status,
        errorCode,
        message: "공유되지 않았거나 공유가 끝난 폴더입니다.",
        timestamp: "2026-11-27T00:00:00.000Z",
      },
    },
  } as unknown as AxiosResponse);

describe("isSharedFolderUnavailableError", () => {
  it("공유가 끝났거나 없는 폴더 errorCode 를 판별한다", () => {
    expect(
      isSharedFolderUnavailableError(
        apiError(404, SHARED_FOLDER_ERROR_CODE.UNAVAILABLE),
      ),
    ).toBe(true);
  });

  it("다른 404 는 판별하지 않는다", () => {
    expect(isSharedFolderUnavailableError(apiError(404, 920001))).toBe(false);
  });

  it.each([
    "<html>Bad Gateway</html>",
    "",
  ])("JSON 이 아닌 오류 본문(%p)은 던지지 않고 판별하지 않는다", (data) => {
    const error = new ApiError({ status: 502, data } as AxiosResponse);
    expect(isSharedFolderUnavailableError(error)).toBe(false);
  });

  it("API 에러가 아니면 판별하지 않는다", () => {
    expect(isSharedFolderUnavailableError(new Error("network"))).toBe(false);
  });
});
