# 기상 지각 집계 규칙 수정

- status: completed
- goal: 기상 지각에 기상 미인증과 같은 성공일·벌금 규칙을 적용한다.
- branch: fix/late-wake-rule-implementation → fix/late-wake-rule → main
- worktree: /private/tmp/kareer-late-wake-rule
- decision: 기존 isLate 값으로 정시 기상만 성공일에 인정하고, 지각은 마감된 날짜에서 기상 누락 1건으로 계산한다. 주간 목표 달성 면제와 오늘·미래 날짜의 벌금 유예는 유지한다.
- validation: pnpm test:weekly-fines, pnpm check-types, pnpm lint 통과. 지각·미인증 결과 일치, 취준 유무, 한국 자정 경계, 목표 달성 면제를 검증했다.
- risk: 조회 시 파생 집계하므로 과거 주간 성공일·벌금에도 새 규칙이 적용된다. DB와 인증 기록은 변경하지 않는다.
