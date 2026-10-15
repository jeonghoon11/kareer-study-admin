# 페이지 왕복 캐시와 취준스 브랜드 정보

- status: completed
- goal: 독립 조회 병렬화, 페이지 왕복 시 서버 데이터 재사용, 브랜드 메타데이터와 설치 아이콘 일치, 필요 시 UI 지연 로딩.
- integration branch/worktree: `feat/query-cache-branding`, `/private/tmp/kareer-study-cache-integration`.
- implementation branch/worktree: `feat/query-cache-branding-implementation`, `/private/tmp/kareer-study-cache-fe`.
- asset branch/worktree: `feat/query-cache-brand-assets`, `/private/tmp/kareer-study-cache-assets`.
- implementation commits: `3981cc2` (아이콘), `405b660` (조회·캐시·메타데이터).

## 결정

- 루트 QueryClientProvider에서 30초 staleTime, 비활성 데이터 30분 gcTime을 사용한다. 캐시는 페이지 이동 동안 유지되며 새로고침·앱 재시작에는 보존하지 않는다.
- 인증 페이지는 신선한 주간 캐시의 명단을 재사용하고, 없으면 경량 `/api/members`를 조회한다. 이 API의 서버 시계와 참여자 조회는 병렬 실행한다.
- 오늘 API의 참여자와 마감 조회는 병렬화한다. 주간 API는 활성 참여자 ID 의존성이 있어 기존 두 단계 병렬 구조를 유지한다.
- 성공 응답을 캐시에 반영하기 전 관련 진행 중 조회를 취소하고, 응답으로 참여자·주간 캐시를 갱신한다. 참여자 전환과 KST 날짜 전환은 이전 폼·파일 응답을 분리한다.
- KST 자정 판단은 서버 시각과 캐시 수신 후 경과 시간을 조합한다. 배경 조회 실패 시 저장된 데이터와 오류 안내를 함께 표시한다.
- 상세 dialog는 조건부 dynamic import, 인증 이미지는 lazy loading을 사용한다. Next App Router의 페이지 코드 분리를 유지한다.
- 지정 SVG를 파비콘 원본으로 사용한다. 같은 SVG로 PWA 192/512px, Apple 180px, OG 1200x630px PNG를 생성했다. description은 `카리어 취업 스터디 인증 사이트`이다.

## 검증

- `pnpm check-types`, `pnpm lint`, `pnpm test:weekly-fines`, `pnpm test:query-cache`, `pnpm build`, `git diff --check`: 통과.
- production build를 `localhost:3100`에서 실행. 실제 `/api/members`, `/api/weeks`, OG 이미지 GET: HTTP 200.
- Playwright mock API E2E: 주간→인증→주간 왕복과 이름·주차 왕복의 캐시 재사용, 주간 목표 변경, 인증 중 이름 전환, WebP 업로드, 기상 마감 변경, 배경 조회 오류의 캐시 유지, description/OG/favicon/manifest, 390px 모바일 overflow, 상세 dialog와 이미지 보기 줄바꿈을 확인했다.
- Playwright 가상 시계 E2E: KST 자정 이후 선택한 참여자는 유지되고 전날 인증이 새 날짜에 표시되지 않음을 확인했다. 인증 API 쓰기는 mock 처리하여 실제 기록은 변경하지 않았다.
- PNG 치수와 렌더링, 원본 SVG의 byte 일치를 확인했다. 모바일 캡처는 implementation worktree의 `output/playwright/cache-mobile.png`에 있다.

## 남은 범위

- main 병합·production 배포와 Vercel/Supabase 리전 조정은 미실행.
- 실제 iOS/Android 홈 화면 설치와 소셜 서비스의 원격 미리보기는 미확인. manifest·아이콘 파일·메타 태그를 검증했다.
- 최초 네트워크 요청의 외부 서비스 지연은 메모리 캐시로 제거되지 않는다.
