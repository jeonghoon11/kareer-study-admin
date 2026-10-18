# 구조와 코드 배치

현재는 기술 명세와 하네스만 있다. 구현할 구조와 데이터 계약은
[tech-spec.md](tech-spec.md)의 4~9절을 따른다. Next.js와 CSS Modules 사용은 확정했다.

## 배치 기준

- 화면 전용 component·query·type은 사용하는 화면 가까이에 둔다.
- 파일 수가 적을 때 빈 components·hooks·utils 폴더를 미리 만들지 않는다.
- 함께 바뀌는 코드만 같은 feature로 묶는다.
- 두 화면의 동일한 비즈니스 규칙을 함께 수정해야 할 때만 공용화한다.
- 우연히 비슷한 UI·코드는 중복을 허용한다.
- 새 계층·wrapper·범용 repository를 미리 추가하지 않는다.
- DB type과 서버 client는 실제 사용처가 생기면 shared/supabase에 둔다.
- Next.js 특수 파일명을 제외한 일반 파일은 kebab-case, 컴포넌트 export는 PascalCase를 쓴다.
- 별도 import alias는 앱 생성 시 tsconfig와 실제 빌드 설정을 함께 맞춘다.

## 서버 경계

- 브라우저는 이름 선택·미리보기·표시 상태를 담당한다.
- 서버는 요청·파일 검증과 Supabase 접근을 담당한다.
- 취준 이미지는 브라우저에서 원본을 보내고 Node.js 업로드 API가 `sharp`로 WebP 변환한다.
  HEIC/HEIF는 `heic-decode`로 픽셀을 읽으며, 원본 4MiB·5천만 화소와 최종 WebP 3MiB를 제한한다.
- DB는 날짜·시각·중복·월 1회 제한과 이력 일관성을 담당한다.
- 참여 기간은 `member_participation_periods`의 시작일 포함·종료일 제외 구간으로 관리한다.
  API는 오늘 명단과 주간 명단을 기간으로 제한하고 날짜별 `isParticipating`을 전달한다.
  프런트엔드는 이 값으로 대상 아님 표시와 성공일·벌금 제외를 판단한다.
- 브라우저에서 server secret을 쓰거나 직접 table·Storage 쓰기를 하지 않는다.
- schema·함수·constraint·RLS·Storage policy는 Supabase Dashboard에서 수동 관리한다.
  이 프로젝트에서는 성공적으로 수동 적용한 뒤 migration SQL을 저장소에서 제거했다.
- Storage와 DB의 부분 실패는 명시적으로 처리하고 기존 성공 기록을 보존한다.

배치와 데이터 경계를 변경하면 이 문서와 기술 명세를 함께 갱신한다.
