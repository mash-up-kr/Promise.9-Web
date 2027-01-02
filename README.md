<div align="center">

<img src="assets/images/favicon.png" width="112" alt="링띵동 앱 아이콘" />

# 링띵동

**저장한 링크, 다시 꺼내 읽어요**

나중에 보려고 저장한 링크를 잊지 않고 읽을 수 있게 돕는 서비스입니다.<br />
iOS · Android · 웹 · 크롬 확장 프로그램을 이 저장소 하나에서 함께 개발합니다.

<a href="https://apps.apple.com/kr/app/id6808223727"><img src="assets/images/store-badges/app-store-badge-ko.svg" height="40" alt="App Store에서 다운로드하기" /></a>&nbsp;
<a href="https://play.google.com/store/apps/details?id=com.mashup.promise9"><img src="assets/images/store-badges/google-play-badge-ko.png" height="40" alt="Google Play에서 다운로드" /></a>

[웹](https://link-ding-dong.com) ·
[크롬 확장 프로그램](https://chromewebstore.google.com/detail/ildmikbfonkjijfippdfholdjcneioab)

<br />

<img src="store/screenshots/ios/01-easy-share.png" width="24%" alt="공유 버튼으로 링크를 바로 저장하는 화면" />
<img src="store/screenshots/ios/02-remind.png" width="24%" alt="리마인드 알림과 홈의 다시 볼 링크를 보여주는 화면" />
<img src="store/screenshots/ios/04-search.png" width="24%" alt="저장한 링크를 검색하는 화면" />
<img src="store/screenshots/ios/06-ai-summary.png" width="24%" alt="링크 내용을 AI로 요약한 화면" />

</div>

## 주요 기능

- **간편 저장**: 보고 있던 앱이나 웹페이지에서 바로 링크를 저장합니다.
- **리마인드**: 정한 날짜에 이메일과 앱 알림으로 링크를 알려줍니다.
- **홈**: 알림을 설정한 링크, 많이 저장한 키워드, 최근 저장한 링크를 한곳에 모아 보여줍니다.
- **AI 요약**: 긴 글을 읽기 전에 핵심 내용을 먼저 확인합니다.
- **검색**: 제목, AI 요약, 메모, 키워드, 폴더로 링크를 찾습니다.
- **폴더**: 이름과 색을 정해 링크를 분류합니다.

## 저장소 구조

iOS · Android · 웹은 하나의 Expo 프로젝트로, 크롬 확장 프로그램은 별도의 Vite 프로젝트로 빌드합니다. 두 프로젝트는 서버 연동 코드, 디자인 토큰, 공용 컴포넌트를 공유합니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/architecture-dark.svg">
  <img src="docs/images/architecture-light.svg" alt="src(iOS · Android · 웹)와 extension(크롬 확장 프로그램)이 packages/ui와 shared를 각각 import하는 구조" width="100%">
</picture>

화살표는 import 방향을, 노란색 상자는 두 프로젝트가 공유하는 코드를 나타냅니다. `src/`와 `extension/`은 서로 import하지 않습니다. `packages/ui/`는 따로 빌드하지 않고, 각 프로젝트가 소스를 직접 가져와 함께 빌드합니다.

### 코드 배치 기준

| 코드 종류 | 위치 | 예시 |
| --- | --- | --- |
| 서버 API 호출, 응답 타입, 오류 코드 | `shared/entities/` | [폴더 조회](shared/entities/folder/folder.queries.ts) |
| 앱 · 웹과 확장 프로그램이 함께 쓰는 컴포넌트 | `packages/ui/` | [리마인드 카드](packages/ui/reminder-card/ReminderCard.tsx) |
| Expo나 네이티브 기능이 필요한 공용 컴포넌트 | `src/components/ui/` | [탭 바](src/components/ui/tab-bar) |
| 한 기능에서만 쓰는 화면과 로직 | `src/features/<기능>/` | [보관함](src/features/archive) |
| 크롬 확장 프로그램 전용 코드 | `extension/src/` | [사이드패널](extension/src/sidepanel) |

### 공용 컴포넌트 설계 원칙

- **동작과 스타일을 분리합니다.** [`Button`](packages/ui/button/Button.tsx)은 누름 · 로딩 · 비활성 상태만 처리합니다. 색과 크기는 `Button`을 기반으로 만든 [`ActionButton`](packages/ui/action-button/ActionButton.tsx)과 [`Chip`](packages/ui/chip/Chip.tsx)에서 정합니다.
- **표시할 값과 콜백만 받습니다.** 앱 · 웹과 확장 프로그램은 날짜를 다루는 방식이 다릅니다. 그래서 [`ReminderOnCard`](packages/ui/reminder-card/ReminderCard.tsx)는 날짜 대신 화면에 표시할 문구를 받습니다.
- **플랫폼별 구현은 파일로 분리합니다.** [`SpinView.tsx`](packages/ui/spinner/SpinView.tsx)와 [`SpinView.web.tsx`](packages/ui/spinner/SpinView.web.tsx)처럼 나누면, 같은 경로로 import해도 플랫폼에 맞는 파일이 선택됩니다.
- **색과 글자 크기는 한 파일에서 관리합니다.** 모든 플랫폼이 [`tokens.css`](shared/styles/tokens.css)를 공통으로 사용합니다.
- **디자인이 다르면 합치지 않습니다.** 앱 · 웹과 디자인이 같은 컴포넌트만 공유하고, 나머지는 확장 프로그램에서 DOM으로 따로 구현합니다.

자세한 기준은 [폴더 구조](docs/conventions/structure.md) 문서에서 확인할 수 있습니다.

## 기술 스택

| 영역 | 기술 |
| --- | --- |
| 공통 | TypeScript, React, react-native-web, NativeWind, TanStack Query, Axios, Zod |
| 앱 · 웹 | Expo, React Native, Expo Router, React Hook Form |
| 크롬 확장 프로그램 | Vite, CRXJS |
| 테스트 · 코드 검사 | Jest, Vitest, Playwright, Maestro, Biome |
| 배포 | EAS, Cloudflare Workers |

## 로컬 실행

Node.js 22가 필요합니다. `corepack enable`을 실행하면 저장소에 지정된 버전의 pnpm을 사용할 수 있습니다.

```bash
git clone https://github.com/mash-up-kr/Promise.9-Web.git
cd Promise.9-Web
corepack enable
pnpm install
cp .env.example .env.local
pnpm web   # http://localhost:8090
```

`pnpm web`을 실행하기 전에 `.env.local`의 `EXPO_PUBLIC_API_BASE_URL`을 입력합니다. 주소는 `.env.example`의 주석에 있습니다. 로그인한 뒤의 화면까지 확인하려면 소셜 로그인 키도 필요합니다.

### 플랫폼별 실행

| 플랫폼 | 명령 | 준비 사항 |
| --- | --- | --- |
| iOS | `pnpm ios` | [iOS 로컬 설정](docs/ios-local-setup.md) |
| Android | `pnpm android` | Android Studio, 에뮬레이터 |
| 크롬 확장 프로그램 | `pnpm --filter promise9-extension dev` | [확장 프로그램 안내](extension/README.md) |

네이티브 모듈을 사용하므로 Expo Go에서는 실행할 수 없습니다.

### 검사와 테스트

```bash
pnpm check                # 린트와 포맷 검사
pnpm exec tsc --noEmit    # 타입 검사
pnpm test                 # 단위 · 통합 테스트
pnpm test:e2e             # 웹 E2E 테스트
```

E2E 테스트를 처음 실행할 때는 `pnpm exec playwright install chromium`으로 브라우저를 먼저 설치합니다.

확장 프로그램의 검사 명령은 [기여 안내](CONTRIBUTING.md)에 있습니다.

## 문서

- 개발 규칙: [공통](docs/conventions/shared.md) · [폴더 구조](docs/conventions/structure.md) · [앱 · 웹](docs/conventions/app-web.md) · [확장 프로그램](docs/conventions/extension.md) · [테스트](docs/conventions/testing.md) · [Git](docs/conventions/git.md)
- 운영: [배포](docs/release.md) · [이용 통계](docs/analytics.md)
- 서버: [Promise.9-Server](https://github.com/mash-up-kr/Promise.9-Server) · [API 문서](https://api.link-ding-dong.com/api-docs)

## 기여

버그 제보와 기능 제안은 [이슈](https://github.com/mash-up-kr/Promise.9-Web/issues)에 남겨 주세요. PR을 올리기 전에 [기여 안내](CONTRIBUTING.md)를 확인해 주세요.

## 만든 사람들

[Mash-Up](https://mash-up.kr) Promise.9 팀이 만들었습니다. 함께한 사람은 [기여자 목록](https://github.com/mash-up-kr/Promise.9-Web/graphs/contributors)에서 확인할 수 있습니다.

## 라이선스

[MIT](LICENSE)
