import { hkdfSync, randomBytes } from 'node:crypto';
import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';
import { parseIpAllowlist } from '../common/throttling/ip-allowlist.js';

// No-op when env vars are injected directly (docker compose services, CI);
// only local shell runs load a .env file.
loadDotenv({ quiet: true });

export const MIN_JWT_SECRET_LENGTH = 32;

const envSchema = z
  .object({
    NODE_ENV: z.string().default('development'),
    PORT: z.coerce.number().int().positive().default(3001),
    // Swagger UI(/docs) 노출 여부. 명시하지 않으면 production에서만 끄고
    // 그 외 환경(로컬 개발 등)에서는 연다.
    SWAGGER_ENABLED: z.enum(['true', 'false']).optional(),

    DATABASE_URL: z.string().default('postgres://localhost:5432/semochal'),
    DATABASE_SSL_CA_PATH: z.string().min(1).optional(),

    // 분산 레이트리밋 저장소(redis:// 또는 rediss://). 비워두면 태스크 메모리의
    // 인메모리 저장소를 쓰므로 스케일아웃 환경에서는 반드시 설정한다.
    REDIS_URL: z.string().default(''),
    API_PROXY_IP_SECRET: z.union([z.literal(''), z.string().min(32)]).default(''),

    AWS_REGION: z.string().default('ap-northeast-2'),

    S3_PUBLIC_BUCKET: z.string().default('semochal-public-dev'),
    S3_PRIVATE_BUCKET: z.string().default('semochal-private-dev'),
    // Local S3-compatible endpoint (LocalStack). Empty keeps the default AWS endpoint.
    S3_ENDPOINT: z.union([z.literal(''), z.string().url()]).default(''),

    // 사업자 서류 보관 기한(일). 워커가 인증 결정(verified/rejected) 후 이 기간이 지난 서류를
    // private 버킷에서 지우고, 결정과 무관하게 제출 후 MAX 기간이 지나면 지운다.
    // MAX는 private 버킷 S3 수명주기 규칙(business_document_max_retention_days)과 같게 둔다.
    VERIFICATION_DOCUMENT_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
    VERIFICATION_DOCUMENT_MAX_RETENTION_DAYS: z.coerce.number().int().positive().default(90),

    // Service email delivery (SES). Empty in local dev — the email worker
    // no-ops and DB notifications keep working without either value.
    SES_FROM_EMAIL: z.string().default(''),
    SES_SUPPORT_FROM_EMAIL: z.string().default(''),
    SQS_EMAILS_QUEUE_URL: z.string().default(''),
    SQS_INBOUND_EMAILS_QUEUE_URL: z.string().default(''),

    TOSS_SECRET_KEY: z.string().default(''),
    // Toss 웹훅 출발 IP 허용목록 (쉼표 구분, 정확 IP + 선택적 IPv4 CIDR).
    // 운영에서는 반드시 설정한다. 개발/테스트 환경만 빈 값으로 둘 수 있다.
    // 잘못된 항목은 파싱 단계에서 throw해 서버 기동이 실패한다.
    TOSS_WEBHOOK_ALLOWED_IPS: z.string().default(''),

    // 결제 진입점(토스/KCP 승인, KCP 거래등록, 빌링키 발급) 차단 스위치. 기본값 false(차단)라
    // 명시적으로 'true'를 넣기 전에는 새 결제가 시작되지 않는다. 이미 결제된 건의 웹훅 정산과
    // 환불 처리는 이 값과 무관하게 계속 동작한다.
    PAYMENTS_ENABLED: z.enum(['true', 'false']).default('false'),
    // 임시: 토스 단건 결제 승인만 여는 스위치. KCP·네이버페이·빌링키 발급은 PAYMENTS_ENABLED를 그대로 따른다.
    // TODO: PAYMENTS_ENABLED로 전체 결제를 열 때 제거한다. 테스트 키로 켜면 실제 청구 없이 정산된다.
    // https://docs.tosspayments.com/reference/using-api/api-keys
    TOSS_PAYMENTS_ENABLED: z.enum(['true', 'false']).default('false'),

    // 네이버페이(결제형) 가맹점 API 자격증명 — bz 서브도메인 결제에 쓴다.
    // https://developer.pay.naver.com 가맹점 심사 후 발급받는다. 비워두면 네이버페이
    // 결제 확인/취소 호출이 502 안내로 막힌다(프론트는 결제 진입 단계에서 이미 막는다).
    NAVERPAY_CLIENT_ID: z.string().default(''),
    NAVERPAY_CLIENT_SECRET: z.string().default(''),
    NAVERPAY_CHAIN_ID: z.string().default(''),

    // ── NHN KCP 표준결제창 네이버페이 (bz 서브도메인) ────────────────────────────
    // https://developer.kcp.co.kr/guide/config 기준. KCP_PRODUCTION=false(기본)이면
    // 테스트 URL(testsmpay/stg-spl)과 사이트코드 T0000을 쓰고, true이면 운영 URL/사이트코드를 쓴다.
    KCP_SITE_CD: z.string().default(''),
    // 파트너관리자 인증센터에서 발급한 서비스 인증서 PEM 원문(헤더/푸터 포함, 줄바꿈 그대로).
    KCP_CERT_INFO: z.string().default(''),
    // 결제 취소 서명데이터(kcp_sign_data)용 개인키 — PKCS8 PEM. 승인에는 불필요하다.
    KCP_PRIVATE_KEY: z.string().default(''),
    // 개인키 비밀번호(암호화된 PKCS8 PEM일 때만 필요).
    KCP_PRIVATE_KEY_PASSWORD: z.string().default(''),
    KCP_PRODUCTION: z.enum(['true', 'false']).default('false'),
    // 모바일 결제창 인증 결과(Ret_URL)를 받는 가맹점 엔드포인트 전체 URL.
    // 비워두면 첫 번째 FRONTEND_ORIGIN + /payments/kcp/return을 쓴다(KCP 요구: https 도메인).
    KCP_MOBILE_RETURN_URL: z.string().default(''),

    NTS_API_KEY: z.string().default(''),

    JWT_SECRET: z.string().min(1).optional(),
    FRONTEND_ORIGIN: z.string().default('http://localhost:3000'),
    API_PUBLIC_URL: z.string().url().default('http://localhost:3001'),
    // CloudFront domain fronting the public S3 bucket; used to build a
    // fully-formed URL for ready public files/ads instead of returning a
    // bare object key. Empty in local dev, where there is no CloudFront.
    PUBLIC_ASSETS_BASE_URL: z.string().default(''),

    GOOGLE_CLIENT_ID: z.string().default(''),
    GOOGLE_CLIENT_SECRET: z.string().default(''),
    GOOGLE_REDIRECT_URI: z.string().url().default('http://localhost:3001/auth/google/callback'),

    NAVER_CLIENT_ID: z.string().default(''),
    NAVER_CLIENT_SECRET: z.string().default(''),
    NAVER_REDIRECT_URI: z
      .string()
      .url()
      .default('http://localhost:3001/auth/social/naver/callback'),

    // Kakao "REST API 키" is the OAuth client_id. The client secret is optional and
    // only sent when enabled in Kakao Developers (앱 > 플랫폼 키 > 클라이언트 시크릿).
    KAKAO_CLIENT_ID: z.string().default(''),
    KAKAO_CLIENT_SECRET: z.string().default(''),
    KAKAO_REDIRECT_URI: z
      .string()
      .url()
      .default('http://localhost:3001/auth/social/kakao/callback'),

    // WebAuthn(패스키) RP 설정. RP ID는 패스키가 유효한 도메인 — production에서는
    // 서비스 도메인(예: semochall.com)으로 반드시 바꿔야 한다.
    WEBAUTHN_RP_ID: z.string().default('localhost'),
    WEBAUTHN_RP_ORIGIN: z.string().url().default('http://localhost:3000'),
    WEBAUTHN_RP_NAME: z.string().default('Semochal'),
  })
  .superRefine((value, ctx) => {
    if (
      value.VERIFICATION_DOCUMENT_MAX_RETENTION_DAYS < value.VERIFICATION_DOCUMENT_RETENTION_DAYS
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['VERIFICATION_DOCUMENT_MAX_RETENTION_DAYS'],
        message:
          'VERIFICATION_DOCUMENT_MAX_RETENTION_DAYS must be >= VERIFICATION_DOCUMENT_RETENTION_DAYS',
      });
    }
    // HS256 key: anything shorter than 32 bytes is brute-forceable offline from one issued token.
    if (
      value.NODE_ENV === 'production' &&
      (value.JWT_SECRET?.length ?? 0) < MIN_JWT_SECRET_LENGTH
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_SECRET'],
        message: `JWT_SECRET must be set to at least ${MIN_JWT_SECRET_LENGTH} characters in production`,
      });
    }
    // TODO: Toss 승인 전에는 허용 IP가 없어 키가 없을 때만 면제한다. 승인 후 키를 넣으면
    // 허용 IP도 함께 강제된다. https://docs.tosspayments.com/reference/using-api/webhook-events
    if (
      value.NODE_ENV === 'production' &&
      value.TOSS_SECRET_KEY &&
      !value.TOSS_WEBHOOK_ALLOWED_IPS.trim()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['TOSS_WEBHOOK_ALLOWED_IPS'],
        message: 'TOSS_WEBHOOK_ALLOWED_IPS must be set in production',
      });
    }
    // KCP 운영 전환 안전장치 — 한쪽만 운영 값으로 바뀐 설정이 조용히 부팅되는 걸 막는다.
    if (value.KCP_PRODUCTION === 'true' && (!value.KCP_SITE_CD || value.KCP_SITE_CD === 'T0000')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['KCP_SITE_CD'],
        message: 'KCP_SITE_CD must be set to the contracted site code when KCP_PRODUCTION is true',
      });
    }
    // 운영 KCP에서 취소 서명 개인키(kcp.client.ts buildKcpSignData)가 없으면 환불·보상 취소가
    // 항상 실패한다 — 부팅을 막는다. 테스트 사이트(T0000)에는 공개 개인키가 없으므로
    // KCP_PRODUCTION=false(staging)에서는 빈 값을 허용한다.
    if (value.KCP_PRODUCTION === 'true' && !value.KCP_PRIVATE_KEY.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['KCP_PRIVATE_KEY'],
        message: 'KCP_PRIVATE_KEY must be set when KCP_PRODUCTION is true',
      });
    }
    // 운영(NODE_ENV=production)에서 결제를 켜려면 실결제 자격증명이어야 한다. 테스트 키로 결제를
    // 열면 실제 청구 없이 주문이 paid로 정산되고, KCP는 거래조회·웹훅 같은 재대사 수단이 없어
    // 어긋난 상태를 되돌릴 수 없다 — PAYMENTS_ENABLED 스위치만 켜서 열리지 않게 부팅을 막는다.
    if (value.NODE_ENV === 'production' && value.PAYMENTS_ENABLED === 'true') {
      if (value.TOSS_SECRET_KEY && !value.TOSS_SECRET_KEY.startsWith('live_')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['TOSS_SECRET_KEY'],
          message: 'TOSS_SECRET_KEY must be a live key when PAYMENTS_ENABLED is true in production',
        });
      }
      if (value.KCP_SITE_CD && value.KCP_PRODUCTION !== 'true') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['KCP_PRODUCTION'],
          message: 'KCP_PRODUCTION must be true when PAYMENTS_ENABLED is true in production',
        });
      }
    }
  });

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  throw new Error(`Invalid environment configuration: ${parsed.error.message}`);
}

const raw = parsed.data;
const jwtSecret = raw.JWT_SECRET ?? randomBytes(32).toString('hex');

export const env = {
  nodeEnv: raw.NODE_ENV,
  port: raw.PORT,
  swaggerEnabled: raw.SWAGGER_ENABLED
    ? raw.SWAGGER_ENABLED === 'true'
    : raw.NODE_ENV !== 'production',

  databaseUrl: raw.DATABASE_URL,
  databaseSslCaPath: raw.DATABASE_SSL_CA_PATH,

  redisUrl: raw.REDIS_URL || undefined,
  apiProxyIpSecret: raw.API_PROXY_IP_SECRET || undefined,

  awsRegion: raw.AWS_REGION,

  s3PublicBucket: raw.S3_PUBLIC_BUCKET,
  s3PrivateBucket: raw.S3_PRIVATE_BUCKET,
  s3Endpoint: raw.S3_ENDPOINT || undefined,

  verificationDocumentRetentionDays: raw.VERIFICATION_DOCUMENT_RETENTION_DAYS,
  verificationDocumentMaxRetentionDays: raw.VERIFICATION_DOCUMENT_MAX_RETENTION_DAYS,
  sesFromEmail: raw.SES_FROM_EMAIL,
  sesSupportFromEmail: raw.SES_SUPPORT_FROM_EMAIL,
  sqsEmailsQueueUrl: raw.SQS_EMAILS_QUEUE_URL,
  sqsInboundEmailsQueueUrl: raw.SQS_INBOUND_EMAILS_QUEUE_URL,

  paymentsEnabled: raw.PAYMENTS_ENABLED === 'true',
  tossPaymentsEnabled: raw.TOSS_PAYMENTS_ENABLED === 'true',
  tossSecretKey: raw.TOSS_SECRET_KEY,
  tossWebhookAllowlist: parseIpAllowlist(
    raw.TOSS_WEBHOOK_ALLOWED_IPS.split(',')
      .map((entry) => entry.trim())
      .filter(Boolean),
  ),

  naverpayClientId: raw.NAVERPAY_CLIENT_ID,
  naverpayClientSecret: raw.NAVERPAY_CLIENT_SECRET,
  naverpayChainId: raw.NAVERPAY_CHAIN_ID,

  kcpSiteCd: raw.KCP_SITE_CD,
  kcpCertInfo: raw.KCP_CERT_INFO,
  kcpPrivateKey: raw.KCP_PRIVATE_KEY,
  kcpPrivateKeyPassword: raw.KCP_PRIVATE_KEY_PASSWORD || undefined,
  kcpProduction: raw.KCP_PRODUCTION === 'true',
  kcpMobileReturnUrl:
    raw.KCP_MOBILE_RETURN_URL || `${raw.FRONTEND_ORIGIN.split(',')[0]?.trim()}/payments/kcp/return`,

  ntsApiKey: raw.NTS_API_KEY,

  jwtSecret,
  // OAuth state HMAC key, derived (HKDF) so it never equals the session-signing key.
  oauthStateSecret: Buffer.from(hkdfSync('sha256', jwtSecret, '', 'semochal/oauth-state', 32)),
  frontendOrigins: raw.FRONTEND_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  apiPublicUrl: raw.API_PUBLIC_URL,
  publicAssetsBaseUrl: raw.PUBLIC_ASSETS_BASE_URL.replace(/\/+$/, ''),

  googleClientId: raw.GOOGLE_CLIENT_ID,
  googleClientSecret: raw.GOOGLE_CLIENT_SECRET,
  googleRedirectUri: raw.GOOGLE_REDIRECT_URI,

  naverClientId: raw.NAVER_CLIENT_ID,
  naverClientSecret: raw.NAVER_CLIENT_SECRET,
  naverRedirectUri: raw.NAVER_REDIRECT_URI,

  kakaoClientId: raw.KAKAO_CLIENT_ID,
  kakaoClientSecret: raw.KAKAO_CLIENT_SECRET,
  kakaoRedirectUri: raw.KAKAO_REDIRECT_URI,

  webauthnRpId: raw.WEBAUTHN_RP_ID,
  webauthnRpOrigin: raw.WEBAUTHN_RP_ORIGIN,
  webauthnRpName: raw.WEBAUTHN_RP_NAME,
};
