# 개인 영어 표현장

Next.js App Router, React, strict TypeScript, Tailwind CSS 4와 PostgreSQL로 만든 1인용 표현장입니다. 영어 표현과 뜻, 여러 예문을 저장하고 영어·한국어로 검색합니다. 회화 연습에서는 예문의 상황을 보고 말한 뒤 원문을 확인합니다. 예문에 상황이 없으면 표현의 뜻을 보여 줍니다. 발음 재생에는 브라우저의 영어 음성을 사용합니다.

AI 교정 및 예문 생성 시 영어 표현과 한국어 뜻을 검토하고, 교정 결과와 예문 3개, 한국어 해석과 상황을 편집창에 반영합니다. 저장 전에 수정할 수 있습니다. 기존 예문은 해석이 빈 상태로 유지되며 편집창에서 빈 해석만 한 번에 최대 20개까지 채울 수 있습니다. 회화 연습에서는 정답을 펼치면 해석이 표시됩니다.

추가한 날짜(한국 시간)를 선택해 해당 날짜의 표현을 볼 수 있습니다. `GET /api/dates`는 날짜별 건수를, `GET /api/expressions?date=YYYY-MM-DD`는 해당 날짜의 표현을 반환합니다. 두 API 모두 로그인 세션이 필요합니다.

표현장에는 일반 목록과 날짜별 모아보기가 있습니다. 목록에는 날짜 선택 UI가 없습니다. 날짜별 보기의 달력은 저장된 날을 표시하며 날짜를 고르면 그날의 표현만 확인합니다. 전체 기록은 가장 최근 날짜만 펼친 채 시작하고 나머지는 날짜 제목을 눌러 펼치거나 접습니다. 스크롤하면 10일씩 더 불러옵니다. 검색·유형 필터는 두 보기에서 모두 작동합니다. `GET /api/history?before=YYYY-MM-DD`는 커서 이전의 날짜 묶음과 다음 커서를 반환하며, `GET /api/history?date=YYYY-MM-DD`는 선택한 하루만 반환합니다. 모든 날짜 경계는 한국 시간입니다.

## 로컬 실행

Node.js 22.9 이상과 PostgreSQL을 준비합니다.

1. `npm ci`로 의존성을 설치합니다.
2. `.env.example`을 `.env.local`로 복사합니다. `DATABASE_URL`에는 대상 PostgreSQL 연결 문자열을 설정합니다. Supabase를 사용하면 프로젝트의 Connect 메뉴에서 제공하는 PostgreSQL 연결 문자열과 연결 보안 설정을 사용합니다.
3. 원하는 개인 접속 키를 `OWNER_KEY`에 저장합니다. 이 값은 앱 로그인에도 사용합니다.
4. (선택) AI 예문 생성을 쓰려면 `NVIDIA_API_KEY`를 설정합니다. 모델은 `NVIDIA_MODEL`로 바꿀 수 있으며 기본값은 `nvidia/nemotron-3-ultra-550b-a55b`입니다. 키는 서버에서만 사용하며 브라우저로 보내지 않습니다.

   HTTP 404, 502, 503, 504 오류가 발생하면 같은 NVIDIA API 키로 `deepseek-ai/deepseek-v4-flash-0731`을 시도합니다. NVIDIA가 이 무료 엔드포인트를 지원 종료 대상으로 표시하고 있어, 같은 오류나 HTTP 410 또는 모델 지원 종료로 분류한 400·422 응답에는 `nvidia/nemotron-3.5-super-vl-120b-a12b`를 마지막으로 호출합니다. 모든 호출은 45초 제한을 공유합니다. `NVIDIA_FALLBACK_MODEL`을 지정하면 지정한 모델 하나만 대체 모델로 사용하며 `off`로 끌 수 있습니다. 웹 오류에 표시된 호출 ID로 운영 로그의 `nvidia.complete` 이벤트에서 `callId`를 검색할 수 있습니다.
5. `npm run migrate`로 테이블을 생성하고 `npm run dev`로 앱을 시작합니다.
6. 브라우저에서 http://localhost:3000 을 열고 접속 키를 입력합니다.

## Vercel 배포

저장소를 Next.js 프로젝트로 가져오고 사용할 환경에 서버 전용 변수 `DATABASE_URL`, `OWNER_KEY`와 필요하면 `NVIDIA_API_KEY`를 등록합니다. 앱 연결에는 Supabase의 풀러 연결 문자열을 사용할 수 있습니다. **새 버전을 배포하기 전에** 대상 DB를 지정하여 `npm run migrate`를 실행합니다. 마이그레이션은 적용 이력을 기록하며 재실행할 수 있습니다. 기존 표현은 최초 추가 시각이 저장되어 있지 않아 마지막 수정 시각을 추가 날짜로 채웁니다. 새 표현부터는 실제 추가 시각이 기록됩니다. 빌드 명령은 `npm run build`입니다. 공유 데이터에 대한 쓰기를 막으려면 미리보기 배포에는 별도 DB를 연결합니다.

## 계층

- `app/`의 화면 컴포넌트가 HTTP API를 호출합니다.
- `app/api/`와 `server/http.ts`가 요청 인증, 파라미터 처리, 응답 변환을 담당합니다.
- `server/application/phrasebook.ts`가 유스케이스와 입력 검증을 담당합니다. 저장소를 인자로 주입받습니다.
- `server/postgres/repository.ts`가 pg 연결 풀과 매개변수 SQL을 관리합니다. 표현과 예문 변경을 하나의 트랜잭션으로 저장합니다.
- `db/`에 스키마 변경 SQL을 보관합니다.

`ui-preview.html`은 브라우저에 데이터를 저장하는 초기 디자인 시안입니다. 실제 앱은 PostgreSQL에 저장합니다.

타입 검사는 `npm run typecheck`, 배포 빌드는 `npm run build`로 실행합니다.


## ChatGPT에서 나만의 회화 저장

Supabase 환경에서 005 마이그레이션 후 db/chatgpt_supabase.sql을 한 번 적용합니다. 서버는 DB 소유자 연결을 사용합니다. 별도 배포에서는 먼저 SQL의 대상 주소를 본인의 고정 운영 도메인으로 변경합니다.

1. 한국어 원문, 쉬운 영어 번역, 본문에 있는 표현과 뜻을 사용자에게 보여 주고 매번 해당 카드의 저장 허락을 받습니다. 수정하면 다시 확인합니다.
2. 승인 후 연결된 Supabase에서 관리자 권한으로 아래 형태의 함수를 한 번 호출합니다. 사용자 입력은 SQL과 분리하여 JSON으로 안전하게 인코딩합니다.
3. 반환된 요청 번호로 net._http_response를 확인합니다. 201 응답의 id로 저장 결과를 확인한 뒤에만 성공을 알립니다. 응답 대기 중에는 재등록하지 않습니다.

```sql
select phrasebook_private.submit_card(
  '{"korean":"잠깐 시간 괜찮으세요?","english":"Do you have a minute?","phrases":[{"phrase":"have a minute","meaning":"잠깐 시간이 있다"}]}'::jsonb
);
```

POST /api/chatgpt/conversations는 2분간 유효한 일회용 Bearer 토큰으로 지정된 카드만 저장합니다. 요청 본문은 무시합니다. 실패한 요청의 만료된 데이터는 다음 발급 시 정리합니다. 사용자 동의는 대화 단계에서 확인하며 서버는 발급 권한과 토큰을 검사합니다.

## ChatGPT MCP로 회화 카드 추가

운영 주소는 https://english-study3.vercel.app/api/mcp 입니다. 직접 연결은 기존 submit_card 경로와 독립적입니다. 007 마이그레이션 후 기존 OWNER_KEY와 DATABASE_URL을 사용합니다. 다른 도메인에 배포하려면 server/mcp-auth.ts의 issuer를 먼저 변경하세요.

1. 영어 스터디에 로그인한 브라우저에서 ChatGPT 플러그인 → + → Add custom MCP server를 선택합니다.
2. 위 주소와 OAuth를 선택합니다. 클라이언트 등록은 CIMD, 공개 클라이언트(none), PKCE S256입니다. 수동 키 입력은 없습니다.
3. 로그인한 영어 스터디에서 카드 추가를 허용하세요. 도구 목록에서 create_conversation을 확인하고 개인용으로 설치합니다.
4. 대화에서 한국어, 영어, 표현과 뜻을 먼저 확인하고 카드마다 저장을 승인합니다. 내용이 바뀌면 다시 확인합니다. 승인 여부는 대화에서 확인하며 서버는 OAuth 권한과 입력을 검사합니다.
5. 인증 코드는 5분, 액세스 토큰은 1시간, 연결은 최대 30일입니다. 연결을 모두 해제하려면 DB 소유자가 DELETE FROM phrasebook_private.mcp_grants 를 실행합니다.

테스트 명령은 node --conditions=react-server --import tsx --test tests/mcp.test.mjs 입니다.
