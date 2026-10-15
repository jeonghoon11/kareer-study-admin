# 초기 기술 명세와 하네스

이 기록은 하네스 초기 작업 당시의 상태다. 현재 구현·검증 상태는 [기술 명세](../../tech-spec.md)를 따른다.

- status: completed
- branch: chore/bootstrap-harness
- worktree: /Users/jangjeonghoon/git/Kareer/kareer-study-admin
- 목표: 취준스 기술 명세 작성과 cafe.routine 범용 하네스 이식
- 범위: 문서, 스킬 8개와 참조 파일, 역할 프로필 4개
- 결정: 기상은 마감 + 5분까지 인증, 초과 시 지각, 기록이 없으면 미인증이다.
- 결정: 카페 콘텐츠·브랜드·SEO·관리자 Auth는 이식하지 않는다.
- 결정: 기존 제안 승인으로 Next.js·CSS Modules를 확정했다. SEED는 채택하지 않았으며 패키지는 아직 설치하지 않았다.
- 결정: 월별 변경은 다음 날 적용, 주말 인증과 이미지 정책은 기존 제안대로 확정했다.
- 후속: 운영 시작일 지정.
- 후속: 앱 기반·배포 환경·Supabase 대상 프로젝트 결정 후 구현.
- 한계: 앱·Supabase 연결·migration 실행과 custom agent 런타임 로딩은 검증하지 않았다.
- 검증: Markdown 50개 로컬 링크·공백, 역할 TOML 4개 구문, 스킬 8개 frontmatter와
  원본 참조 파일 누락 여부, AGENTS.md 100줄 제한, git diff --check 통과.
- commit·push·PR: 수행하지 않음.
