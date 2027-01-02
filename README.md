<div align="center">

<img src="assets/images/favicon.png" width="112" alt="링띵동 앱 아이콘" />

# 링띵동

**저장한 링크, 다시 꺼내 읽어요**

저장해두고 결국 다시 못 본 링크를 필요한 때 다시 꺼내주는 서비스입니다.<br />
iOS · Android · 웹 · 크롬 확장 프로그램을 이 저장소 하나에서 만듭니다.

<a href="https://apps.apple.com/kr/app/id6808223727"><img src="assets/images/store-badges/app-store-badge-ko.svg" height="48" alt="App Store에서 다운로드하기" /></a>&nbsp;
<a href="https://play.google.com/store/apps/details?id=com.mashup.promise9"><img src="assets/images/store-badges/google-play-badge-ko.png" height="48" alt="Google Play에서 다운로드" /></a>

[웹](https://link-ding-dong.com) ·
[크롬 확장 프로그램](https://chromewebstore.google.com/detail/ildmikbfonkjijfippdfholdjcneioab)

<br />

<img src="store/screenshots/ios/01-easy-share.png" width="24%" alt="공유 버튼으로 링크를 바로 저장하는 화면" />
<img src="store/screenshots/ios/02-remind.png" width="24%" alt="홈에서 다시 볼 링크를 보여주는 화면" />
<img src="store/screenshots/ios/04-search.png" width="24%" alt="저장한 링크를 검색하는 화면" />
<img src="store/screenshots/ios/06-ai-summary.png" width="24%" alt="링크 내용을 AI로 요약한 화면" />

</div>

## 주요 기능

- **쉬운 공유**: 보고 있던 앱이나 웹페이지에서 바로 링크를 저장합니다.
- **홈에서 재발견**: 잊고 있던 링크를 홈에서 다시 보여줍니다.
- **리마인드**: 정한 날짜에 이메일과 앱 알림으로 링크를 다시 알려줍니다.
- **검색**: 제목, AI 요약, 메모, 키워드, 폴더로 링크를 찾습니다.
- **AI 요약**: 긴 글의 핵심을 먼저 확인합니다.
- **폴더**: 이름과 색을 정해 링크를 정리합니다.

## 한 저장소, 네 플랫폼

iOS · Android · 웹은 Expo 앱 하나로, 크롬 확장 프로그램은 별도의 Vite 앱으로 빌드합니다. 두 앱이 서버 연동 코드, 디자인 토큰, 공용 컴포넌트를 함께 씁니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/architecture-dark.svg">
  <img src="docs/images/architecture-light.svg" alt="src(iOS · Android · 웹)와 extension(크롬 확장 프로그램)이 packages/ui와 shared를 각각 import하는 구조" width="100%">
</picture>

화살표는 import 방향이고, 노란색 상자는 두 앱이 함께 쓰는 코드입니다. `src/`와 `extension/`은 서로 import하지 않고, 함께 쓸 코드는 `shared/`나 `packages/ui/`로 옮깁니다.

### 코드를 두는 기준

| 코드의 성격 | 위치 | 예 |
| --- | --- | --- |
| 서버가 정한 것 (API, 응답 형식, 오류 코드) | `shared/entities/` | [폴더 조회](shared/entities/folder/folder.queries.ts) |
| 여러 플랫폼이 같은 모습으로 쓰는 컴포넌트 | `packages/ui/` | [리마인드 카드](packages/ui/reminder-card/ReminderCard.tsx) |
| Expo나 네이티브 기능이 필요한 공용 컴포넌트 | `src/components/ui/` | [탭 바](src/components/ui/tab-bar) |
| 한 기능에서만 쓰는 화면과 로직 | `src/features/<기능>/` | [보관함](src/features/archive) |
| 크롬 API가 필요한 코드 | `extension/src/` | [사이드패널](extension/src/sidepanel) |

### 컴포넌트를 설계하는 방식

- **동작과 모양을 나눕니다.** [`Button`](packages/ui/button/Button.tsx)은 누름 · 로딩 · 비활성 상태만 다루고, 색과 크기는 이를 감싸는 [`ActionButton`](packages/ui/action-button/ActionButton.tsx)과 [`Chip`](packages/ui/chip/Chip.tsx)이 정합니다.
- **공용 컴포넌트는 표시할 값과 콜백만 받습니다.** 날짜를 다루는 방식이 앱과 확장 프로그램에서 달라, [`ReminderCard`](packages/ui/reminder-card/ReminderCard.tsx)는 형식을 맞춘 문구를 받아 보여주기만 합니다.
- **플랫폼 차이는 파일로 나눕니다.** 사용하는 쪽은 같은 이름으로 import하고, 웹에서는 `.web.tsx` 파일이 선택됩니다. 예: [`SpinView.tsx`](packages/ui/spinner/SpinView.tsx) · [`SpinView.web.tsx`](packages/ui/spinner/SpinView.web.tsx)
- **색과 글자 크기는 한 파일에서 관리합니다.** 모든 플랫폼이 [`tokens.css`](shared/styles/tokens.css)를 가져다 씁니다.
- **모양이 다르면 억지로 합치지 않습니다.** 확장 프로그램은 디자인이 앱과 같은 컴포넌트만 공유하고, 나머지는 DOM으로 따로 만듭니다.

자세한 규칙은 [폴더 구조](docs/conventions/structure.md) 문서에 있습니다.

## 개발 시작하기

Node.js 22와 pnpm이 필요합니다.

```bash
git clone https://github.com/mash-up-kr/Promise.9-Web.git
cd Promise.9-Web
corepack enable
pnpm install
cp .env.example .env.local   # EXPO_PUBLIC_API_BASE_URL 을 채웁니다
pnpm web                     # http://localhost:8090
```

로그인까지 확인하려면 `.env.example`에 적힌 소셜 로그인 키도 필요합니다.

| 플랫폼 | 실행 | 안내 |
| --- | --- | --- |
| iOS | `pnpm ios` | 서명 설정이 필요합니다. [iOS 로컬 실행](docs/ios-local-setup.md) |
| Android | `pnpm android` | Android Studio와 에뮬레이터가 필요합니다. |
| 크롬 확장 프로그램 | `pnpm --filter promise9-extension dev` | [확장 프로그램 안내](extension/README.md) |

네이티브 모듈을 사용하므로 Expo Go로는 실행할 수 없습니다.

```bash
pnpm check      # 린트와 포맷 검사 (Biome)
pnpm test       # 단위 · 통합 테스트 (Jest)
pnpm test:e2e   # 웹 E2E 테스트 (Playwright)
```

## 문서

- 개발 규칙: [공통](docs/conventions/shared.md) · [앱 · 웹](docs/conventions/app-web.md) · [확장 프로그램](docs/conventions/extension.md) · [테스트](docs/conventions/testing.md) · [Git](docs/conventions/git.md)
- 운영: [배포](docs/release.md) · [이용 통계](docs/analytics.md)
- 서버: [Promise.9-Server](https://github.com/mash-up-kr/Promise.9-Server) · [API 문서](https://api.link-ding-dong.com/api-docs)

## 기여하기

버그 제보와 제안은 [이슈](https://github.com/mash-up-kr/Promise.9-Web/issues)로 남겨 주세요. 코드를 보내기 전에는 [기여 안내](CONTRIBUTING.md)를 확인해 주세요.

## 만든 사람들

[Mash-Up](https://mash-up.kr) Promise.9 팀이 만들었습니다. [기여자 보기](https://github.com/mash-up-kr/Promise.9-Web/graphs/contributors)

## 라이선스

[MIT](LICENSE)
