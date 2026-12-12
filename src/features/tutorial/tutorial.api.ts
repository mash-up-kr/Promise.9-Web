import { apiClient } from "@shared/api";

/** 튜토리얼을 끝냈거나 건너뛴 기록. 멱등이라 실패하면 다음 실행에서 다시 보낸다. */
export async function finishAppTutorial(): Promise<void> {
  await apiClient.put("/users/me/app-tutorial");
}
