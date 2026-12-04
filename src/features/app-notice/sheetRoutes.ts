// _layout.tsx 에서 sheetScreenOptions 로 등록한 루트 시트 라우트. 닫히는 중인 iOS 네이티브 모달 위에
// push 하면 새 시트가 그 뒤에 깔려서, 최상단이 시트가 아닐 때만 띄운다.
export const SHEET_ROUTES = [
  "create-link",
  "create-folder",
  "edit-folder",
  "move-links",
  "app-install",
  "notification-prompt",
  "share-guide",
];
