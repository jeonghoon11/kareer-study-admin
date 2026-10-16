# React와 Next.js 작업 기준

앱은 Next.js 16.4.1, React 19.3.0, TypeScript, App Router로 구현했다.
현재 경로와 서버 API는 소스 코드에 반영되어 있다. 프레임워크 동작은 설치된 버전의
공식 문서와 `node_modules/next/dist/docs/`를 기준으로 확인한다.

## 렌더링과 상태

- page와 layout은 서버의 조회·조합 책임을 갖고 상호작용 경계만 Client Component로 둔다.
- 페이지 전체를 필요 없이 하나의 거대한 Client Component에 넘기지 않는다.
- Provider는 실제 소비 범위에만 둔다.
- 파생 값은 렌더링 중 계산하고 사용자 행동은 이벤트 핸들러에서 처리한다.
- useEffect는 외부 시스템 동기화에만 사용하고 목적이 드러나는 이름을 붙인다.
- 같은 규칙을 공유하지 않는 코드를 custom hook으로 성급하게 추출하지 않는다.
- 오래된 참여자 요청이 새 참여자 화면을 덮어쓰지 않게 한다.
- 루트 Client Provider에서 안정적인 TanStack QueryClient를 공유한다. query staleTime은 30초,
  gcTime은 30분이며 메모리 캐시만 사용한다. 페이지 이동에는 유지하지만 새로고침·앱 재시작 후 복원하지 않는다.
- 주간·명단·참여자/날짜별 오늘 상태를 별도 queryKey로 둔다. 같은 key 요청은 Query가 합치며,
  성공 mutation은 오늘 상태와 해당 주 cache를 갱신하거나 무효화한다.
- `serverNow`로 KST 날짜를 계산한다. 캐시가 머문 경과시간만 더해 자정 만료를 감지하고 즉시 다시 조회한다.
  클라이언트 시계는 경과시간 측정에만 쓰며 서버 판정 시각을 대신하지 않는다.
- cache가 있는 background refetch가 실패하면 저장된 화면을 유지하고 오류를 함께 알린다.
- 배포 버전은 빌드 시 고정해 서버 API와 클라이언트가 같은 ID를 사용한다. 앱 진입·복귀·재연결 시
  버전을 비교하며, 미저장 입력과 진행 중 mutation이 있으면 새로고침하지 않는다.
- 기상 시간 입력은 서버 값과 수정 초안을 구분한다. 백그라운드 재조회로 초안을 덮어쓰지 않는다.

## 데이터와 오류

- Server Component는 서버 query를 직접 호출하며 내부 HTTP API를 다시 거치지 않는다.
- mutation은 입력 검증, DB 호출, 실패 처리, 화면 갱신 흐름이 보이도록 작성한다.
- Supabase의 data와 error를 모두 확인하고 오류를 빈 목록으로 바꾸지 않는다.
- 서버 쓰기에는 server secret을 쓰므로 DB 함수 실행 권한과 내부 제약까지 검증한다.
- RLS를 우회하는 secret을 사용하는 작업을 RLS로 보호된다고 설명하지 않는다.
- 사용자 이름 선택을 session이나 본인 확인으로 취급하지 않는다.
- 인증과 이미지 변경 결과를 오래된 cache로 표시하지 않는다.
- loading·error·not-found 파일은 실제 대기·오류·없는 경로에 필요할 때 추가한다.

## 최소 검증

- 앱 생성 후 package.json에 실제 등록된 typecheck·lint·build script를 사용한다.
- DB 규칙은 중복·동시 요청과 한국 시간 경계 중심으로 검증한다.
- UI는 이름 선택, 두 인증, 이미지 보기, 시간 변경을 모바일과 키보드로 확인한다.
- 프레임워크 버전·hosting 업로드 한도·환경 변수 계약은 도입 시 확정한다.
