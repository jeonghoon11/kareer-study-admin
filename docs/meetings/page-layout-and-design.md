# 페이지 구성과 시각 디자인 결정

- status: approved
- participants: PM, PD
- context: 취준스 주간 현황·인증 화면의 정보 구조와 디자인 방향 확정

## 결정

- `/`는 주간 플래너로 구성한다. 상단 서비스 이름·인증 이동 링크, 기간·주 이동, 주간 표 순서다.
- 주간 표는 참여자 행, 월~일 열로 유지하고 각 날짜 셀에 기상·취준을 별도 줄로 표시한다.
- 오늘 열과 날짜를 식별하되 상태를 색상만으로 전달하지 않는다.
- 모바일도 표를 유지한다. 이름 열은 고정하고 요일은 키보드로 이동 가능한 가로 스크롤이다.
- `/certify`는 날짜, 네이티브 이름 선택, 기상·취준 카드, 접을 수 있는 마감 변경 순서다.
- 기상은 마감+5분까지 인증, 초과하면 지각, 기록이 없으면 미인증이다. 취준은 이미지 저장 여부에 따라 인증·미인증이다.
- 기존 브랜드 자산이 제시되지 않아 차분한 회백색 바탕과 초록·호박·회색·파랑 상태색을 사용한다.
- UI 패키지와 외부 폰트를 추가하지 않고 의미 있는 HTML, CSS Modules, 시스템 한글 폰트를 사용한다.
- 취준 이미지 모달은 반응형으로 만들고 원본 비율·키보드 닫기·포커스 복귀를 지원한다.

## 근거와 수용 기준

- WAI 표 지침에 따라 실제 데이터 표는 `<th>`와 `<td>`로 구성하고 행·열 관계를 `scope`로 표시한다.
- 성공·오류는 해당 인증 카드에서 보여주고 다른 인증을 막지 않는다.
- 화면 폭 320px 이상에서 모바일 표를 가로 탐색할 수 있으며 선택·제출은 키보드로 가능하다.
- 인증 상태 텍스트와 대비를 구현에서 확인하고, 제출·조회 오류는 미인증 상태와 구분한다.
- 기상 10:00의 경계는 10:05:00.000까지 인증, 그 직후부터 지각이다.

## 담당과 후속 작업

- FE: 결정된 페이지 배치와 시각 규칙을 React UI로 구현한다.
- BE: 기상·이미지 상태, 날짜/월 정책, 공개 열람과 Supabase 접근을 구현한다.
- PM: 변경 적용일은 다음 날, 월간 한 번, 주말 포함을 확인했다. 이 회의에서 정책 미결은 없다.
- PD: UI 구현 이후 실제 화면의 반응형·접근성 흐름을 검토한다.
- 운영: Supabase 프로젝트는 Kareer 조직에 생성됨. 운영 시작일과 Vercel 프로젝트 연결을 확인한다.

## 참고 자료

- [Next.js App Router 설치](https://nextjs.org/docs/app/getting-started/installation)
- [Supabase Next.js quickstart](https://supabase.com/docs/guides/getting-started/quickstarts/nextjs)
- [Supabase Storage buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals)
- [W3C WAI tables](https://www.w3.org/WAI/tutorials/tables/)
- [Vercel Next.js deployment](https://vercel.com/docs/frameworks/full-stack/nextjs)
