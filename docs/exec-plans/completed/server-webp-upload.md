# 서버 WebP 변환과 업로드 검증

- status: completed
- goal: 브라우저 WebP 인코딩에 의존하지 않고 JPG·PNG·WebP·HEIC/HEIF를 서버에서 WebP로 저장한다.
- acceptance: 실제 Storage 파일의 MIME·signature·3MiB 제한과 새로고침 후 표시, 잘못된 입력 거부를 E2E로 확인한다.
- PR branch: `fix/server-webp-upload`
- task branch: `fix/server-webp-upload-implementation`
- worktree: `/private/tmp/kareer-server-webp-upload`

## 결정

- 브라우저 변환과 비동기 처리 상태를 제거하고 원본 파일을 보낸다. HEIC는 저장 전 파일명으로 선택 상태를 알린다.
- `sharp`는 WebP 인코딩, `heic-decode`는 HEIC/HEIF 픽셀 디코딩에 사용한다. 기본 sharp 바이너리는 HEIC/HEVC를 읽지 못한다.
- 원본은 Vercel 요청 한도 이내인 4MiB, 해상도는 5천만 화소, 최종 WebP는 3MiB로 제한한다. 기존 UUID 경로·날짜·version·실패 정리 흐름은 유지한다.
- 테스트는 production 빌드와 Playwright CLI를 사용한다. DB만 fixture로 대체하고 실제 Storage에도 저장·다운로드한다. 운영 참여자의 인증을 테스트로 변경하지 않는다.

## 검증

- `pnpm check-types`, `pnpm lint`, `pnpm build`, `git diff --check` 통과.
- `STUDY_E2E_REAL_STORAGE=1 node --env-file=<기존 로컬 환경 파일> scripts/test-study-upload.mjs` 통과.
- JPG·PNG·WebP·HEIC 업로드, 실제 Storage의 `image/webp`·RIFF/WEBP signature·최종 크기, 새로고침 후 이미지 디코딩 확인.
- 브라우저 canvas 인코딩과 createImageBitmap을 강제로 실패시켜도 정상 동작 확인.
- 손상 파일·빈 파일·원본 크기 초과·SVG 위장·손상 HEIC의 415 응답과 Storage 쓰기 차단 확인.
- 테스트가 생성한 실제 Storage object는 종료 시 정리했다. 빌드 trace에 HEIC·sharp 배포 자산 포함 확인.
- 사용자가 지정한 과거 누락 인증 3건을 운영 SQL Editor에서 이미지 없이 보완하고 결과를 확인했다. 기존 행은 보존했고 시각은 보정 시각으로 기록했다. 개인별 값과 실행 SQL은 Git에 저장하지 않는다.
- 증빙은 worktree의 `output/playwright/study-upload-e2e.png`, `manual-checkin-correction.png`에 있으며 Git에서는 제외한다.

## 남은 확인

- push·PR·배포는 하지 않았다. 변경 배포 후 실제 아이폰 사진으로 확인해야 한다.
- 물리 아이폰 테스트와 production 환경의 변환 함수 실행은 미검증이다.
- HEIC 디코더는 요청 스레드에서 동작한다. 동시 업로드가 증가하면 worker 분리를 검토한다.
