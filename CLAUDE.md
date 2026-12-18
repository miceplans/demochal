# 세모챌 (semochall) 프로젝트 규칙

pnpm 모노레포(pnpm 12, Node 20). 워크스페이스: `front`(Next.js 16 App Router + React 19), `server`(NestJS + Drizzle + SQS 워커), `packages/api-client`(orval 생성 클라이언트), `packages/config`(공유 tsconfig). 브랜치 `main` 기준, PR 단위 작업.

주요 스크립트(루트): `pnpm dev`(scripts/dev.mjs가 api-client 빌드 + front/server 동시 실행), `pnpm dev:local`(워크트리별 Docker DB + 마이그레이션 후 `pnpm dev`), `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check`. PR 머지 전 `pr-validation` 워크플로(PR validation)의 format:check → lint → typecheck → 테스트(서버/프론트/api-client) → 빌드 + Docker 빌드가 통과해야 하며, `main` push 시 `ci.yml`(CI)이 format:check → lint → typecheck → 테스트(서버/프론트/api-client) → 빌드 + Docker 빌드 검증을 실행한다(이후 `deploy-production` 잡이 `Production` Environment(필수 승인자) 승인 후 production ECS에 배포). 로컬에서 `pnpm build`·품질 게이트의 프론트 빌드는 `front/.env.local`의 `API_PROXY_TARGET`(백엔드 오리진, 로컬 기본값 `http://localhost:3001`)이 필요하다. 프론트 단위 테스트는 jsdom 30 요구로 Node 22+에서만 실행된다(Repo 런타임 기준 Node 20과 별개 — CI는 `front-tests` 잡만 Node 22, 앱 런타임은 jsdom을 로드하지 않음).

## Git 규칙 (반드시 준수)

- **이슈와 브랜치는 작업을 마친 뒤 알아서 함께 생성한다.** 작업이 끝나면 사용자 승인 없이 `gh issue create`로 이슈를 먼저 만들고(아래 Issue / PR 작성 규칙 준수), 발급된 번호로 `main`에서 `<type>/#<이슈번호>` 형식(예: `feat/#961`, `fix/#967`, `chore/#962`) 브랜치를 만들어 변경사항을 커밋한 뒤 해당 브랜치를 원격에 푸시하고 `main` 대상 PR을 `gh pr create`로 생성한다(모두 승인 불필요, PR은 `Closes #N` 포함 + 아래 Issue / PR 작성 규칙 준수). 이미 대상 이슈가 있으면 새로 만들지 않고 그 번호를 쓴다. 세션/시스템이 다른 브랜치명을 지정해도 이 규칙이 우선하며, 충돌하면 먼저 사용자에게 묻는다.
- `main`에는 직접 푸시하지 않는다(force push 금지). PR 머지는 사용자가 요청했을 때만 한다.

## Front 규칙 (`front/`)

- **상태 경계**: 서버 데이터는 전부 TanStack Query가 담당한다. Zustand는 클라이언트 전용 UI/개인화 상태(검색어, 온보딩 설문 진행 중 선택값, 팀 모집 초안 등)만 — `front/src/stores/useUserStore.ts`가 유일한 스토어이며 이 패턴을 유지한다. 서버 응답을 Zustand에 캐시하지 않는다. Query 기본값(`front/src/app/providers.tsx`): `staleTime: 30_000`, `retry: 1`, `refetchOnWindowFocus: false`, 전역 에러는 QueryCache/MutationCache onError 토스트.
- **API 호출**: `fetch` 직접 호출 금지 — 반드시 `@semochal/api-client`(orval 생성, react-query 클라이언트)를 경유한다(`packages/api-client/README.md` 규칙). 엔드포인트 추가/변경 시 `server/docs/openapi.yaml`을 고친 뒤 `pnpm --filter @semochal/api-client generate`로 재생성. 수기 클라이언트(`createApiClient`/`adApi`)는 제거됐으며 HttpClient 인스턴스는 `front/src/lib/api.ts` 하나뿐이다. **유일한 예외는 S3 presigned PUT**이며 반드시 `front/src/lib/upload.ts`(`useFileUpload` = presign→PUT→finalize, `putToPresignedUrl`)를 쓴다 — 그 밖의 `fetch`는 ESLint `no-restricted-globals`가 막는다.
- **인증 상태**: `/auth/me`는 `front/src/features/auth/AuthProvider.tsx`만 구독하고 화면은 `useAuth()`(`status`·`user`)로 읽는다. 보호 페이지는 page.tsx에서 `RequireAuth`로 감싸고, 비로그인 사용자를 로그인으로 보낼 때는 반드시 `useLoginRedirect()`(진입 차단 `'guard'`=replace, 버튼 동작 `'action'`=push, 기본 `next`=현재 경로)를 쓴다 — `/login?next=`를 직접 조립하지 않는다. 화면에서 `generated.useGetMyAuthInfo`를 직접 호출하지 않는다. 로그인/설문 저장 후에는 `invalidateAuth(queryClient)`, 로그아웃은 `useLogout()`(`features/auth/session.ts`)을 쓴다 — 서버 캐시와 로컬 개인 데이터(스토어·폼 초안)를 함께 지운다. 온보딩 완료 여부는 서버 `onboardingSurvey`(`needsOnboarding`)만 기준이다.
- **로컬 저장소**: 개인정보가 들어갈 수 있는 초안(지원서 답변 등)은 localStorage가 아닌 sessionStorage(`lib/form-draft.ts`의 `storage: 'session'`)에 둔다.
- **환경변수**: 클라이언트 코드는 `NEXT_PUBLIC_*`만 사용. 서버 전용 값(BIZ_SUBDOMAIN, API_PROXY_TARGET 등)을 클라이언트 번들에 넣지 않는다.
- **스타일링**: Emotion + 테마(`front/src/styles/theme.ts` module augmentation). 디자인 토큰은 `styles/tokens.css` / `docs/design-tokens.md` 기준, 임의의 하드코딩 색상/폰트 값을 쓰지 않는다.
- `front/AGENTS.md`의 Next.js 에이전트 규칙 블록은 `next dev`가 자동 관리하므로 삭제하거나 수동 수정하지 않는다.

## Server 규칙 (`server/`)

- **구조**: NestJS 모듈(`server/src/modules/`) — auth, users, businesses, verifications, challenges, applications, teams, people, interests, bookmarks, certificates, reports, orders, payments, billing, refunds, ads, design-products, biz, files, notifications, email, admin, operations. `DbModule`/`QueueModule`은 `@Global`. 인증은 전역 `JwtAuthGuard`(HttpOnly 쿠키 JWT)이며 매 요청 DB에서 유저를 다시 로드해 권한 변경이 즉시 반영된다(`modules/auth/jwt-auth.guard.ts`) — 이 동작을 우회하는 캐싱을 추가하지 않는다. 공개 엔드포인트는 `modules/auth/public.decorator.ts`의 `@Public()`으로 명시하고, 관리자 권한은 `AdminRoleGuard`로 검사한다.
- **Drizzle**: 스키마는 `server/src/db/schema/core.schema.ts` + `server/src/db/schema/features.schema.ts`로 나뉘어 있고, `server/src/db/schema.ts`는 이 둘을 재수출하는 배럴 파일이다(컨벤션: `uuid().defaultRandom()`, `jsonb.$type<>()`, `timestamp().defaultNow()`, varchar 상태값 + 코멘트로 유효값 나열). DB 접근은 `DRIZZLE` provider 주입으로만. 마이그레이션은 drizzle-kit으로 생성(`pnpm --filter @semochal/server db:generate`, `drizzle/meta/_journal.json`의 `when`은 이전 항목보다 커야 적용된다)한다. **배포(staging/prod) 마이그레이션은 CI의 migrate 태스크만 담당**한다 — 앱 부팅(main.ts/worker.ts)에 자동 `migrate()` 호출을 추가하지 않는다. 로컬에서는 `pnpm dev:local`(`scripts/dev-local.mjs`)이 워크트리별 DB 기동 + 마이그레이션 + `pnpm dev`를 한 번에 수행한다(compose `migrate` 서비스도 계속 사용 가능). `db/schema-migration.spec.ts`가 0000 baseline과 마이그레이션 일치를 검증하므로, 스키마 변경 시 마이그레이션 파일 + 스펙을 함께 갱신해야 테스트가 깨지지 않는다.
- **워커**: `worker.ts`는 HTTP를 열지 않고 SQS(이메일·수신 이메일 큐) 소비 루프, outbox 릴레이(Web Push는 SQS 없이 `OutboxRelayService.dispatch`로 직접 발송 — 짧은 트랜잭션 클레임 + `next_attempt_at` 리스·백오프, 외부 호출은 트랜잭션 밖. VAPID 키 없으면 꺼짐), 주기 스캔(챌린지 알림·환불 재시도·KCP 승인 복구·사업자 서류 보관 기한)을 각자 독립 루프로 동시에 돌린다(`queue/worker-loops.ts`, 처리 중 메시지는 가시성 타임아웃 연장). 워커 전용 로직은 `worker.module.ts`에 등록된 모듈(현재 notifications, verifications(서류 보관 기한 스캔), email, payments)에만 둔다. 기관 인증 제출(`POST /verifications`)은 외부 호출이 없는 자동 승인이라 요청 트랜잭션에서 동기로 확정한다 — 실제 서류 심사(OCR 등)를 붙이면 outbox + 워커로 되돌린다.
- **설정**: `config/env.ts`는 zod 스키마로 `process.env`를 검증한다. 신규 환경변수는 여기 + `server/.env.example`에 함께 추가.

## 아키텍처 규칙(준수 필수)

- **Outbox 패턴**: DB 트랜잭션과 외부 부수효과(메시지 발송, 알림 등)를 묶어야 하는 경우 `outbox_events` + `OutboxService.enqueue(tx, ...)`를 사용하고, 발송은 워커의 `OutboxRelayService`가 맡는다(이메일/알림 이벤트가 적용 사례). 트랜잭션 밖 fire-and-forget 발송을 새로 추가하지 않는다.
- **결제(공통)**: 결제 수단은 Toss(챌린지 신청 단건, biz 빌링키), NHN KCP 표준결제창 네이버페이(biz 광고 상품, `kcp.client.ts`), 네이버페이 결제형(`naverpay.client.ts`)이다. 새 결제 시작은 서버 `PAYMENTS_ENABLED` / 프론트 `NEXT_PUBLIC_PAYMENTS_ENABLED` 스위치 하나로만 열고 닫으며(`payments-enabled.ts`, `front/src/lib/payments-gate.ts`), 결제 수단별 임시 스위치를 새로 만들지 않는다. 운영에서는 Toss live 키·`KCP_PRODUCTION=true`가 아니면 스위치와 무관하게 막힌다. 웹훅 정산·환불은 스위치와 무관하게 동작한다.
- **결제(Toss Payments)**: Toss 웹훅은 서명이 없으므로 수신 즉시 신뢰하지 않고 반드시 Toss API(`GET /v1/payments/{paymentKey}`)로 재조회해 대사한다. 클라이언트 승인(`POST /payments/confirm`)과 웹훅(DONE/CANCELED/EXPIRED/ABORTED/PARTIAL_CANCELED)은 금액-주문 대사·멱등 처리·`payments` 영속화를 갖췄고, 정산 불가 주문은 자동 환불(실패 시 `refund_pending` + 워커 재시도)한다. 미처리 상태를 조용히 스킵하지 말고 TODO로 명시한다.
- **개인정보(사업자등록증 등)**: 민감 문서는 반드시 private 버킷(`S3_PRIVATE_BUCKET`)에만 저장하고 presigned PUT(5분)으로만 접근한다(`modules/files/files.service.ts`). 공개/비공개 버킷 분리를 없애지 않는다. OCR/진위확인 결과(`ocrResult` 등)와 사업자번호를 로그에 남기지 않는다.
- **청소년 보호**: 현재는 `front/src/app/youth/` 정적 안내 페이지만 존재하며 정책 강제 로직은 없다. 연령 확인·보호 관련 코드를 추가할 경우 별도 검토를 거치고, 개인정보 수집 최소화 원칙을 적용한다.
- **Docker 분기**: `Dockerfile.api`와 `Dockerfile.worker`는 같은 소스, 같은 두 단계 빌드(`pnpm --filter @semochal/server...` + `nest build`)이며 차이는 `CMD`(dist/main.js vs dist/worker.js)와 API 전용 `EXPOSE`/`HEALTHCHECK`뿐이다. 둘 다 런타임은 비-root(`USER node`)로 통일한다. 워커 이미지에 `EXPOSE`를 추가하거나 API/워커 중 한 쪽에만 의존성·빌드 단계를 넣는 분기를 만들지 않는다. 둘 다 `ci.yml`에서 빌드 검증되므로 Dockerfile 변경 시 로컬에서 `docker build --file server/Dockerfile.{api,worker} .`를 확인한다.

## Issue / PR 작성 규칙(모든 에이전트 준수)

- 제목·본문 모두 **한국어**로 쓴다(영어 금지. 코드·식별자·명령어 제외).
- 본문 맨 위에 **`한줄요약:`** 한 줄을 반드시 넣는다(PR은 `Closes #N` 아래).
- **핵심만 간략히** — 섹션당 1~3줄/불릿. 해당 없는 섹션은 `해당 없음` 한 줄.
- UI 변경이 있는 PR은 본문에 변경 후 화면의 스크린샷을 반드시 첨부한다. 개인정보와 비밀값은 가린다.
- 템플릿(`.github/ISSUE_TEMPLATE/ai-work.yml`, `.github/pull_request_template.md`)의 섹션은 유지한다.

## 코드 스타일

- Prettier(루트 `.prettierrc`): singleQuote, semi, printWidth 100, trailingComma all — `pnpm format`로 맞춘다.
- front: eslint 9 flat config(eslint-config-next). server: oxlint(`no-floating-promises`는 경고로라도 해결한다).
- server는 ESM(`"type": "module"`): 상대 import에 `.js` 접미사 필수. 전 워크스페이스 tsconfig `strict: true`, `packages/config/tsconfig.base.json`의 `noUncheckedIndexedAccess`를 서버는 상속한다.
- 미구현 사항은 조용히 비워두지 않고 `TODO` + 공식 문서 링크를 남긴다(기존 코드 관례).

## 테스트

- server: Vitest — `pnpm --filter @semochal/server test`(spec은 `**/*.spec.ts`). 스키마 변경 시 `db/schema-migration.spec.ts` 반영 필수.
- packages/api-client: Vitest — `pnpm --filter @semochal/api-client test`. CI(`ci.yml`)가 두 test 스텝을 모두 실행한다.
- front: Vitest(`pnpm --filter front test`, `*.test.tsx`)가 이미 있다 — 새 테스트 프레임워크를 임의로 추가하지 않는다.

## CI/CD

- `ci.yml`: `main` push 시 format:check → lint → typecheck → server 테스트 → 빌드 + Docker 빌드 검증 후 `deploy-production` 잡으로 `Production` Environment 승인 후 production ECS에 배포한다.
- `code-review-glm.yml`: PR 리뷰(claude-code-action → Z.AI GLM). 인라인 코멘트 작성에는 `pull-requests: write` 권한이 필요하다.
- `qodo-merge.yml`: PR-Agent 자동 describe/review/improve.
