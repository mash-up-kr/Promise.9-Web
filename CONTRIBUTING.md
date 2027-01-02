# 기여 안내

링띵동에 관심을 가져 주셔서 감사합니다.

## 버그 제보와 제안

[이슈](https://github.com/mash-up-kr/Promise.9-Web/issues)로 남겨 주세요. 버그는 재현 방법, 사용한 기기와 앱 버전을 함께 적어 주시면 빠르게 확인할 수 있습니다.

보안 문제는 이슈에 공개하지 말고 [고객지원](https://link-ding-dong.com/support)에 있는 이메일로 알려 주세요.

## 코드 변경

1. 이슈에서 변경 방향을 먼저 논의합니다. 오타처럼 작은 수정은 바로 PR을 보내도 됩니다.
2. `dev`에서 브랜치를 만듭니다. 브랜치 · 커밋 · PR 작성 방법은 [Git 컨벤션](docs/conventions/git.md)을 따릅니다.
3. 새 코드를 둘 위치는 [폴더 구조](docs/conventions/structure.md)에서 확인합니다.
4. 동작이 바뀌면 테스트를 함께 작성합니다. 작성 방법은 [테스트 컨벤션](docs/conventions/testing.md)에 있습니다.
5. 아래 검사를 통과한 뒤 `dev`로 PR을 보냅니다.

```bash
pnpm check
pnpm test
pnpm exec tsc --noEmit
```

`extension/`, `shared/`, `packages/ui/`를 바꿨다면 확장 프로그램도 확인합니다.

```bash
pnpm --filter promise9-extension test
pnpm --filter promise9-extension exec tsc --noEmit
```
