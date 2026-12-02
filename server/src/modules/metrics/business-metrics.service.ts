import { Inject, Injectable } from '@nestjs/common';
import {
  CloudWatchClient,
  PutMetricDataCommand,
  type MetricDatum,
} from '@aws-sdk/client-cloudwatch';
import { and, eq, gte, inArray, sql } from 'drizzle-orm';
import { env } from '../../config/env.js';
import { DRIZZLE, type Database } from '../../db/drizzle.provider.js';
import { applications, businesses, challenges, payments, users } from '../../db/schema.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const count = sql<number>`count(*)::int`;

/**
 * Grafana(CloudWatch 데이터소스)로 보는 서비스 지표. 모두 시점 값(gauge)이며 개인정보 없이
 * 집계 숫자만 담는다. 이름을 바꾸면 Grafana 대시보드
 * (infra/grafana/business-metrics-dashboard.json)도 함께 바꾼다.
 */
export const BUSINESS_METRIC_NAMES = [
  'UsersTotal', // 탈퇴하지 않은 회원(관리자 제외)
  'MemberUsers', // 개인 회원(role=user)
  'BusinessUsers', // 기관 회원(role=business)
  'SuspendedUsers', // 정지된 회원(탈퇴 제외)
  'WithdrawnUsers', // 누적 탈퇴
  'SignupsLast24h', // 최근 24시간 신규 가입(관리자 제외)
  'VerifiedBusinesses', // 인증된 기관
  'PublishedChallenges', // 게시 중 챌린지
  'ApplicationsTotal', // 누적 제출물
  'ApplicationsLast24h', // 최근 24시간 제출물
  'RevenueLast24h', // 최근 24시간 결제 완료 순매출(원, 환불 차감)
] as const;

export type BusinessMetricName = (typeof BUSINESS_METRIC_NAMES)[number];
export type BusinessMetrics = Record<BusinessMetricName, number>;

/** CloudWatch PutMetricData 입력으로 변환한다. 원 단위 매출만 Unit=None, 나머지는 Count. */
export function toMetricData(metrics: BusinessMetrics, timestamp: Date): MetricDatum[] {
  return BUSINESS_METRIC_NAMES.map((name) => ({
    MetricName: name,
    Value: metrics[name],
    Unit: name === 'RevenueLast24h' ? 'None' : 'Count',
    Timestamp: timestamp,
  }));
}

/**
 * 워커가 주기적으로 DB를 집계해 CloudWatch 커스텀 메트릭(`BUSINESS_METRICS_NAMESPACE`)으로
 * 올린다. Grafana Cloud는 이미 연결된 CloudWatch integration 역할(infra/terraform/grafana.tf)로
 * 이 네임스페이스를 읽는다. RDS는 private subnet이라 Grafana가 DB를 직접 조회하지 않는다.
 * 네임스페이스가 비어 있으면(로컬 개발) 워커가 이 스캔을 돌리지 않는다.
 * https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/publishingMetrics.html
 */
@Injectable()
export class BusinessMetricsService {
  private readonly client = new CloudWatchClient({ region: env.awsRegion });

  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async collect(now = new Date()): Promise<BusinessMetrics> {
    const dayAgo = new Date(now.getTime() - DAY_MS);
    // 원시 sql 조각은 컬럼 인코더를 거치지 않으므로 drizzle timestamp 컬럼과 같은 ISO 문자열로 넘긴다
    // (Date를 그대로 넘기면 pg가 로컬 타임존 오프셋으로 직렬화해 timestamp 비교가 어긋난다).
    const dayAgoIso = dayAgo.toISOString();
    const active = sql`${users.withdrawnAt} is null and ${users.role} <> 'admin'`;

    const [userRow] = await this.db
      .select({
        total: sql<number>`count(*) filter (where ${active})::int`,
        members: sql<number>`count(*) filter (where ${active} and ${users.role} = 'user')::int`,
        business: sql<number>`count(*) filter (where ${active} and ${users.role} = 'business')::int`,
        suspended: sql<number>`count(*) filter (where ${active} and ${users.suspended})::int`,
        withdrawn: sql<number>`count(*) filter (where ${users.withdrawnAt} is not null)::int`,
        signups: sql<number>`count(*) filter (where ${users.role} <> 'admin' and ${users.createdAt} >= ${dayAgoIso})::int`,
      })
      .from(users);
    const [verifiedBusinesses] = await this.db
      .select({ count })
      .from(businesses)
      .where(eq(businesses.verificationStatus, 'verified'));
    const [publishedChallenges] = await this.db
      .select({ count })
      .from(challenges)
      .where(eq(challenges.status, 'published'));
    const [applicationRow] = await this.db
      .select({
        total: count,
        recent: sql<number>`count(*) filter (where ${applications.createdAt} >= ${dayAgoIso})::int`,
      })
      .from(applications);
    // 결제 완료 정의는 관리자 대시보드(admin.service.ts getDashboard)와 같다: paid + legacy done.
    const [revenueRow] = await this.db
      .select({
        net: sql<number>`coalesce(sum(${payments.amount} - ${payments.refundedAmount}), 0)::int`,
      })
      .from(payments)
      .where(and(inArray(payments.status, ['paid', 'done']), gte(payments.approvedAt, dayAgo)));

    return {
      UsersTotal: userRow?.total ?? 0,
      MemberUsers: userRow?.members ?? 0,
      BusinessUsers: userRow?.business ?? 0,
      SuspendedUsers: userRow?.suspended ?? 0,
      WithdrawnUsers: userRow?.withdrawn ?? 0,
      SignupsLast24h: userRow?.signups ?? 0,
      VerifiedBusinesses: verifiedBusinesses?.count ?? 0,
      PublishedChallenges: publishedChallenges?.count ?? 0,
      ApplicationsTotal: applicationRow?.total ?? 0,
      ApplicationsLast24h: applicationRow?.recent ?? 0,
      RevenueLast24h: revenueRow?.net ?? 0,
    };
  }

  /** 집계 후 한 번의 PutMetricData로 올린다(호출당 최대 1000개라 한 번이면 충분하다). */
  async publish(namespace = env.businessMetricsNamespace, now = new Date()): Promise<number> {
    const metrics = await this.collect(now);
    const data = toMetricData(metrics, now);
    await this.client.send(new PutMetricDataCommand({ Namespace: namespace, MetricData: data }));
    return data.length;
  }
}
