# 참여 중단과 재참여 이력

- status: completed
- goal: 기존 인증·이미지를 보존하며 기상·취준을 함께 중단하고 재참여일부터 재개한다.
- branch: feat/member-participation-implementation → feat/member-participation-periods → main
- worktree: /private/tmp/kareer-member-participation
- decision: `member_participation_periods`의 `[starts_on, ends_on)` 이력을 사용한다. 종료일을 지우거나 `is_active`를 변경하지 않는다.
- DB: Dashboard에서 테이블·겹침 검증 trigger·날짜 판정 함수와 기존 인증/마감/오늘 상태 함수 4개에 참여 기간 검증을 적용했다.
- backup: 운영 DB의 비공개 `backup_participation_20261018` 스키마에 기존 테이블 데이터와 함수 정의 7개를 보관했다. 데이터 일치·RLS·클라이언트 접근 차단을 검증했다. 같은 DB 내 복사본이며 Storage 파일 복제본은 아니다.
- validation: DB transaction에서 종료일·재참여일·겹침 거절·비참여 상태의 함수 4개 거절을 검증하고 테스트 변경은 rollback했다. 기존 기상·취준 행 수가 유지됐다.
- validation: typecheck·lint·build·참여 기간/벌금/캐시 테스트 통과. 로컬 production API와 기존 운영 API의 과거 인증·이미지 URL·마감 데이터가 동일하며, 종료 다음 주는 9명임을 확인했다. Chrome에서도 과거 행 유지와 다음 주 제외를 확인했다.
- follow-up: 재참여가 확정되면 운영자가 복귀일을 시작일로 하는 새 기간을 추가한다. 기존 종료일과 최초 가입일은 유지한다.
- risk: 참여 기간 관리 UI는 없으며, 주간 목표는 기존 주 단위 설정을 유지한다.
