# 카리어 취준스 에이전트 지도

작업 시작 시 [docs/workflow.md](docs/workflow.md)를 읽고 작업 범위에 맞는
문서와 스킬만 추가로 읽는다. 사용자 지시가 저장소 지침보다 우선한다.

## 문서 지도

- [docs/tech-spec.md](docs/tech-spec.md): 확정 요구, 제안 정책, 참여자별
  기상 마감, 화면, Supabase 데이터·권한·완료 기준의 원본.
- [docs/workflow.md](docs/workflow.md): 브랜치, worktree, 검증, commit·PR 절차.
- [docs/harness.md](docs/harness.md): 하네스 구성, 이식 범위, 알려진 한계.
- [docs/design.md](docs/design.md): 표·인증 흐름·모바일·접근성 검토 기준.
- [docs/architecture.md](docs/architecture.md): 파일 배치, 공용화와 서버 경계.
- [docs/nextjs.md](docs/nextjs.md): Next.js 채택 시 적용할 React·서버 작업 기준.

## Skill 지도

- [create-feature-branch](.agents/skills/create-feature-branch/SKILL.md):
  PR 단위 상위 브랜치 준비.
- [work-on-task-worktree](.agents/skills/work-on-task-worktree/SKILL.md):
  작업별 브랜치·worktree 준비와 통합.
- [commit-task-changes](.agents/skills/commit-task-changes/SKILL.md):
  검증한 변경만 한국어 Conventional Commit으로 기록.
- [record-task-context](.agents/skills/record-task-context/SKILL.md):
  작업 재개·완료 정보 기록.
- [toss-frontend-fundamentals](.agents/skills/toss-frontend-fundamentals/SKILL.md):
  프런트엔드 작성·리팩터링·리뷰의 네 가지 코드 판단 기준.
- [web-design-guidelines](.agents/skills/web-design-guidelines/SKILL.md):
  구현 UI 품질·접근성 검수. 외부 fetch는 먼저 확인한다.
- [seed-design](.agents/skills/seed-design/SKILL.md):
  SEED를 채택하는 경우에만 공식 계약·설치·검증에 사용한다.
- [cross-functional-team](.agents/skills/cross-functional-team/SKILL.md):
  여러 직군의 공동 검토가 필요한 작업에 사용한다.

## 역할 지도

- [.codex/agents/pm.toml](.codex/agents/pm.toml): 제품 정책·우선순위·완료 기준.
- [.codex/agents/pd.toml](.codex/agents/pd.toml): 사용자 흐름·표·모바일·접근성.
- [.codex/agents/fe.toml](.codex/agents/fe.toml): React UI 구현과 검증.
- [.codex/agents/be.toml](.codex/agents/be.toml): Supabase·DB 규칙·Storage.

## 공통 원칙

- 사용자 응답은 한국어 존댓말로 작성하고 과장·아부를 피한다.
- 확정 요구와 설계 제안을 구분하고, 해석이 여러 가지인 정책은 먼저 확인한다.
- minimal diff를 우선하고 파일 이동·이름 변경·의존성 추가는 먼저 확인한다.
- 검색은 rg를 우선하며 독립적인 파일 읽기는 가능하면 병렬 실행한다.
- 명령의 목적을 짧게 설명하고 비파괴적 로컬 검증은 바로 실행한다.
- 패키지 설치·네트워크 접근·외부 fetch·파괴적 작업은 먼저 확인한다.
- 가독성 > 예측 가능성 > 응집도 > 결합도 순서로 판단하고 성급한 공용화를 피한다.
- 로그인 없이 이름을 선택한다. 이름 선택을 본인 인증으로 설명하지 않는다.
- 기상·취준 인증은 독립적으로 관리하고 서버 시각·한국 날짜를 사용한다.
- 실제 secret·개인정보·환경 설정값을 코드, 문서, 로그, Git에 기록하지 않는다.
- 지침 변경 시 원본 문서와 이 지도, 관련 역할 파일의 참조를 함께 확인한다.
