# PWA 배포 버전 자동 반영

- status: completed
- goal: 앱 진입·복귀 시 새 배포 버전을 반영하고 미저장 입력과 진행 중 요청을 보호한다.
- acceptance: 주기 조회 없이 버전 변경만 새로고침하고, 사진·시간 초안·저장 중에는 보류한 뒤 작업 완료 시 재개한다.
- PR branch: `feat/pwa-auto-update`
- task branch: `feat/pwa-auto-update-implementation`
- worktree: `/private/tmp/kareer-pwa-auto-update`

## 결정

- 빌드마다 UUID를 공개 버전 ID로 주입해 클라이언트와 `/api/app-version`이 같은 ID를 사용한다. API는 브라우저·CDN 캐시를 금지한다.
- production에서 앱 진입·visibility 복귀·focus·online 때 확인한다. 입력·저장으로 보류했다면 보호 해제 시 다시 확인한다.
- 사용자가 반복 조회를 원하지 않아 30초 타이머를 제외했다. Vercel webhook·Supabase Realtime·서비스 워커는 추가하지 않았다.
- 선택한 사진·수정한 기상 시간은 폼에서 보호하고, 진행 중인 저장은 QueryClient 전체 mutation으로 보호한다. 사진 제출 후 이름을 바꿔도 완료 전에는 새로고침하지 않는다.
- 기상 시간의 서버 값과 null 기반 입력 초안을 분리해 background refetch가 초안을 덮어쓰지 않게 했다.
- 새 의존성은 없다. 기존 설치를 로컬 clone copy해 worktree를 준비했다.

## 검증

- `pnpm check-types`, `pnpm lint`, `pnpm build`, `git diff --check` 통과.
- `pnpm test:study-upload`의 production Next.js·Playwright E2E 통과.
- 동일 버전·503·잘못된 버전 응답에서 화면 유지, 31초 경과에도 주기 조회 없음 확인.
- 앱 복귀 시 새 버전 전체 새로고침, 기상 시간 초안과 재조회 시 유지, 저장 성공 후 새로고침 확인.
- 사진 선택 중 및 제출 후 이름을 바꾼 진행 중 업로드의 보호, 업로드 완료 후 새로고침 확인.
- 기존 JPG·PNG·WebP·HEIC 변환과 손상·빈 파일·용량 초과·위장 파일 거부도 통과했다.
- 이번 E2E의 DB·Storage는 로컬 fixture이며 운영 데이터는 변경하지 않았다. 증빙은 `output/playwright/app-update-e2e.png`에 있다.

## 운영 확인

- 사용자가 main 병합을 요청했다. push·배포는 이 작업에 대해 아직 요청하지 않았다.
- 최초 배포 시 이미 열린 구버전 화면에는 확인 코드가 없으므로 한 번 직접 새로고침해야 한다. 이후 버전부터 자동 확인한다.
- 실제 Vercel 배포 간 전환과 물리 아이폰에서의 복귀 동작은 미검증이다.
