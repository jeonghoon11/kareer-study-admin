# 하네스 구성

## 원칙

- AGENTS.md는 문서와 스킬로 안내하는 100줄 이하의 지도다.
- 제품 정책과 데이터 규칙은 tech-spec.md 한 곳을 원본으로 사용한다.
- 반복 절차는 .agents/skills, 역할 지침은 .codex/agents에 둔다.
- 한 번의 실패만으로 hook·자동화·CI를 늘리지 않는다.
- 여러 직군 검토는 cross-functional-team 스킬로 수행하되 같은 파일을 병렬 수정하지 않는다.
- 역할 프로필이 없는 런타임에서는 부모가 해당 TOML의 지침을 위임 내용에 전달한다.

## 이식 내역

원본은 로컬 `/Users/jangjeonghoon/git/cafe.routine`이다.

- 스킬 8개와 하위 rules·references·assets를 함께 가져왔다.
- PM·PD·FE·BE 프로필은 취준스 정책과 책임에 맞게 수정했다.
- 브랜치·worktree·검증·작업 기록 절차를 유지했다.
- develop이 없는 초기 저장소와 이번 하네스 작업에 대한 예외를 명시했다.
- Frontend Fundamentals 규칙·참조와 SEED 참고 자산은 원본을 보존했다.
- 외부 지침 fetch와 설치는 사용자 네트워크 정책을 먼저 따르도록 보완했다.
- SEED는 선택 사항이며 패키지 도입을 강제하지 않는다.
- 카페 제품·브랜드·메뉴·주소·SEO·관리자 Auth 규칙, 카페 자산·회의·완료 이력은 제외했다.
- 기존 CI는 Next.js·패키지 버전·secret·script에 의존하므로 복사하지 않았다.
  앱 구성 이후 실제 script와 lockfile을 기준으로 설정한다.
- .env와 실제 secret, node_modules, 빌드 결과물은 복사하지 않았다.

## 검증과 한계

- 문서 변경은 로컬 링크·스킬 참조·TOML 구문·도메인 잔재를 확인한다.
- 역할 파일은 저장소의 지침 자산이다. 현재 세션에 custom agent가 자동 등록되었다고
  간주하지 않으며 실제 런타임 로딩은 별도 확인이 필요하다.
- web-design-guidelines의 최신 체크리스트를 조회해 화면의 시맨틱 구조·키보드·대비·모바일 흐름을 확인했다.
- SEED Design은 참고 자산만 유지하며 제품 패키지로 도입하지 않았다.
- 자동 context 잔량 감지·자동 새 대화·자동 배포는 구성하지 않았다.
- 작업 재개 정보는 docs/exec-plans/active, 완료 기록은 completed에 작성한다.
- 앱의 typecheck·lint·production build와 API 모킹 Playwright E2E를 실행했다.
- Supabase Dashboard에서 수동 구성 객체·초기 데이터·익명 읽기 및 쓰기 권한을 확인했다.
- Vercel project와 공개 환경변수는 준비했다. 서버 secret 등록과 production 배포는 남아 있다.
