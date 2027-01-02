import type { LinkFolderRef } from "@shared/types/link.types";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { FolderBadge } from "./FolderBadge";

const FOLDER: LinkFolderRef = { folderId: 1, folderName: "디자인" };

describe("FolderBadge", () => {
  test("폴더가 지정되면 폴더명을 렌더하고 '폴더선택'은 노출하지 않는다", async () => {
    await render(<FolderBadge folder={FOLDER} folderColor="purple" />);
    expect(screen.getByText("디자인")).toBeOnTheScreen();
    expect(screen.queryByText("폴더선택")).toBeNull();
  });

  test("폴더가 없으면(미분류) '미분류'와 '폴더선택'을 함께 노출한다", async () => {
    await render(<FolderBadge folder={null} />);
    expect(screen.getByText("미분류")).toBeOnTheScreen();
    expect(screen.getByText("폴더선택")).toBeOnTheScreen();
  });

  // #299 D15 — 시안 1657:20752: 미분류도 칩 모양(r8 · gray-700 배경)이고 글자는 13/16 SemiBold white/60.
  test("미분류는 배경 있는 칩으로 그린다", async () => {
    await render(<FolderBadge folder={null} />);
    const label = screen.getByText("미분류");
    expect(label.props.className).toContain("text-label-2-semibold");
    expect(label.props.className).toContain("text-opacity-white-60");
    expect(label.parent?.props.className).toContain("bg-gray-700");
    expect(label.parent?.props.className).toContain("rounded-lg");
  });

  test("미분류 상태에서 '폴더선택'을 누르면 onSelectFolder 가 호출된다", async () => {
    const onSelectFolder = jest.fn();
    await render(<FolderBadge folder={null} onSelectFolder={onSelectFolder} />);
    fireEvent.press(screen.getByText("폴더선택"));
    expect(onSelectFolder).toHaveBeenCalledTimes(1);
  });

  test("지정 폴더 칩을 누르면 onOpenFolder 가 호출된다", async () => {
    const onOpenFolder = jest.fn();
    await render(
      <FolderBadge
        folder={FOLDER}
        folderColor="purple"
        onOpenFolder={onOpenFolder}
      />,
    );
    fireEvent.press(screen.getByRole("button", { name: "디자인 폴더 열기" }));
    expect(onOpenFolder).toHaveBeenCalledTimes(1);
  });
});
