import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Table } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import * as schema from './schema.js';

const drizzleDirectory = resolve(import.meta.dirname, '../../drizzle');
const journal = JSON.parse(
  readFileSync(resolve(drizzleDirectory, 'meta/_journal.json'), 'utf8'),
) as {
  entries: Array<{ tag: string; when: number }>;
};
const baselineTag = journal.entries[0]?.tag;

describe('baseline schema migration', () => {
  it('tracks and creates every table in the current core schema', () => {
    expect(journal.entries).toHaveLength(71);
    expect(baselineTag).toMatch(/^0000_/);

    const sql = readFileSync(resolve(drizzleDirectory, `${baselineTag}.sql`), 'utf8');

    for (const table of [
      'users',
      'businesses',
      'verifications',
      'challenges',
      'applications',
      'orders',
      'payments',
      'files',
      'notifications',
    ]) {
      expect(sql).toContain(`CREATE TABLE "${table}"`);
    }

    expect(sql).toContain('CONSTRAINT "users_email_unique" UNIQUE("email")');
    expect(sql.match(/uuid PRIMARY KEY DEFAULT gen_random_uuid\(\) NOT NULL/g)).toHaveLength(9);
    expect(sql).toContain('"password_hash" text NOT NULL');
    expect(sql).toContain('"start_date" timestamp NOT NULL');
    expect(sql).toContain('"end_date" timestamp NOT NULL');
    expect(sql).toContain('"payload" jsonb NOT NULL');
    expect(sql).toContain('"provider_payment_key" varchar(200) NOT NULL');

    for (const foreignKey of [
      'applications_challenge_id_challenges_id_fk',
      'applications_user_id_users_id_fk',
      'businesses_owner_user_id_users_id_fk',
      'challenges_business_id_businesses_id_fk',
      'notifications_user_id_users_id_fk',
      'orders_application_id_applications_id_fk',
      'orders_user_id_users_id_fk',
      'payments_order_id_orders_id_fk',
      'verifications_business_id_businesses_id_fk',
    ]) {
      expect(sql).toContain(foreignKey);
    }
  });
});

describe('0070_ads_blog_promotion migration', () => {
  it('adds the blog promotion flag as not purchased for existing ads', () => {
    const tag = journal.entries[70]?.tag;
    expect(tag).toBe('0070_ads_blog_promotion');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain(
      'ADD COLUMN IF NOT EXISTS "blog_promotion" boolean DEFAULT false NOT NULL',
    );
  });
});

describe('0069_ads_sns_promotion migration', () => {
  it('adds the SNS promotion flag as not purchased for existing ads', () => {
    const tag = journal.entries[69]?.tag;
    expect(tag).toBe('0069_ads_sns_promotion');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain(
      'ADD COLUMN IF NOT EXISTS "sns_promotion" boolean DEFAULT false NOT NULL',
    );
  });
});

describe('0068_ad_products_period_prices migration', () => {
  it('adds weekly/monthly prices and backfills only unset rows', () => {
    const tag = journal.entries[68]?.tag;
    expect(tag).toBe('0068_ad_products_period_prices');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "weekly_price" integer DEFAULT 0 NOT NULL');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "monthly_price" integer DEFAULT 0 NOT NULL');
    expect(sql).toContain('"daily_price" * 6 WHERE "weekly_price" = 0');
    expect(sql).toContain('"daily_price" * 20 WHERE "monthly_price" = 0');
  });
});

describe('0067_promotion_mailbox_backfill migration', () => {
  it('moves only support threads received at news@ to the promotion mailbox', () => {
    const tag = journal.entries[67]?.tag;
    expect(tag).toBe('0067_promotion_mailbox_backfill');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain(`SET "mailbox" = 'promotion'`);
    expect(sql).toContain('news@semochall');
    expect(sql).toContain(`"created_at" >= '2026-12-21 00:00:00'`);
    expect(sql).not.toMatch(/DROP|DELETE/);
  });
});

describe('0066_promotion_emails migration', () => {
  it('adds the mailbox column and the once-per-recipient send log', () => {
    const tag = journal.entries[66]?.tag;
    expect(tag).toBe('0066_promotion_emails');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain(
      `ADD COLUMN IF NOT EXISTS "mailbox" varchar(20) DEFAULT 'support' NOT NULL`,
    );
    expect(sql).toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS "promotion_emails_recipient_email_unique"',
    );
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0065_application_emails migration', () => {
  it('creates the per-recipient result email table without destructive DDL', () => {
    const tag = journal.entries[65]?.tag;
    expect(tag).toBe('0065_application_emails');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "application_emails"');
    expect(sql).toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS "application_emails_request_application_unique"',
    );
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0064_files_card_key migration', () => {
  it('adds a nullable card_key column without destructive DDL', () => {
    const tag = journal.entries[64]?.tag;
    expect(tag).toBe('0064_files_card_key');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "card_key" text;');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0063_ads_challenge_id migration', () => {
  it('adds a nullable challenge reference to ads without destructive DDL', () => {
    const tag = journal.entries[63]?.tag;
    expect(tag).toBe('0063_ads_challenge_id');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain(
      'ADD COLUMN IF NOT EXISTS "challenge_id" uuid REFERENCES "challenges"("id");',
    );
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0062_users_profile_private migration', () => {
  it('adds a non-null profile_private flag defaulting to public without destructive DDL', () => {
    const tag = journal.entries[62]?.tag;
    expect(tag).toBe('0062_users_profile_private');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain(
      'ADD COLUMN IF NOT EXISTS "profile_private" boolean DEFAULT false NOT NULL',
    );
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0055_user_occupation migration', () => {
  it('adds a nullable occupation column without destructive DDL', () => {
    const tag = journal.entries[55]?.tag;
    expect(tag).toBe('0055_user_occupation');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "occupation" varchar(20)');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0056_split_youth_occupation migration', () => {
  it('clears the retired 청소년 occupation without destructive DDL', () => {
    const tag = journal.entries[56]?.tag;
    expect(tag).toBe('0056_split_youth_occupation');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain(`UPDATE "users" SET "occupation" = NULL WHERE "occupation" = '청소년'`);
    expect(sql).toContain(`"onboarding_survey" - 'occupation'`);
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0026_challenge_poster_file migration', () => {
  it('adds an optional poster reference without destructive DDL', () => {
    const tag = journal.entries[26]?.tag;
    expect(tag).toBe('0026_challenge_poster_file');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "poster_file_id" uuid');
    expect(sql).toContain('REFERENCES "files"("id") ON DELETE SET NULL');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0033_challenge_posting_metadata migration', () => {
  it('adds challenge metadata and visibility without destructive DDL', () => {
    const tag = journal.entries[33]?.tag;
    expect(tag).toBe('0033_challenge_posting_metadata');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    for (const column of ['summary', 'hashtags', 'topics', 'inquiry_contact', 'visibility']) {
      expect(sql).toContain(`ADD COLUMN IF NOT EXISTS "${column}"`);
    }
    expect(sql).toContain("DEFAULT 'public'");
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0034_ads_paused_by migration', () => {
  it('adds the paused_by column without destructive DDL', () => {
    const tag = journal.entries[34]?.tag;
    expect(tag).toBe('0034_ads_paused_by');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ALTER TABLE "ads" ADD COLUMN IF NOT EXISTS "paused_by" varchar(10)');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0005_reconcile_auth_reports migration', () => {
  it('adds the OAuth and report contract without destructive DDL', () => {
    const tag = journal.entries[5]?.tag;
    expect(tag).toBe('0005_reconcile_auth_reports');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "google_subject"');
    expect(sql).toContain('ALTER COLUMN "password_hash" DROP NOT NULL');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "target_id"');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "reported_user_id"');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0001_add_google_auth migration', () => {
  it('adds social-login columns to users', () => {
    const tag = journal.entries[1]?.tag;
    expect(tag).toMatch(/^0001_/);

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');

    expect(sql).toContain('ALTER TABLE "users" ADD COLUMN "auth_provider" varchar(20)');
    expect(sql).toContain('ALTER TABLE "users" ADD COLUMN "google_id" varchar(255)');
    expect(sql).toContain('ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL');
    expect(sql).toContain('CONSTRAINT "users_google_id_unique" UNIQUE("google_id")');
  });
});

describe('0002_add_ads migration', () => {
  it('creates the ad_products and ads tables', () => {
    const tag = journal.entries[2]?.tag;
    expect(tag).toMatch(/^0002_/);

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');

    expect(sql).toContain('CREATE TABLE "ad_products"');
    expect(sql).toContain('CREATE TABLE "ads"');
    expect(sql).toContain('ads_business_id_businesses_id_fk');
    expect(sql).toContain('ads_product_id_ad_products_id_fk');
  });
});

describe('0003_ads_fixes migration', () => {
  it('adds ad reservation expiry and a one-product-per-placement constraint', () => {
    const tag = journal.entries[3]?.tag;
    expect(tag).toMatch(/^0003_/);

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');

    expect(sql).toContain('ALTER TABLE "ads" ADD COLUMN "expires_at" timestamp');
    expect(sql).toContain('ad_products_placement_unique');
  });
});

describe('0004 platform extension migration', () => {
  it('creates the engagement/biz/admin tables and widens orders and profiles', () => {
    const tag = journal.entries[4]?.tag;
    expect(tag).toMatch(/^0004_/);

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');

    for (const table of [
      'teams',
      'team_members',
      'bookmarks',
      'payment_cards',
      'inquiries',
      'certificates',
      'reports',
      'admin_settings',
    ]) {
      expect(sql).toContain(`CREATE TABLE "${table}"`);
    }

    expect(sql).toContain('ALTER TABLE "orders" ALTER COLUMN "application_id" DROP NOT NULL');
    expect(sql).toContain('ALTER TABLE "orders" ADD COLUMN "ad_id" uuid');
    expect(sql).toContain('ALTER TABLE "challenges" ADD COLUMN "category" varchar(100)');
    expect(sql).toContain('ALTER TABLE "challenges" ADD COLUMN "view_count" integer DEFAULT 0');
    expect(sql).toContain('ALTER TABLE "users" ADD COLUMN "onboarding_survey" jsonb');
    expect(sql).toContain('CONSTRAINT "bookmarks_user_id_challenge_id_unique"');
    expect(sql).toContain('CONSTRAINT "team_members_team_id_user_id_unique"');
    expect(sql).toContain('orders_ad_id_ads_id_fk');
  });
});

describe('migration chain coverage', () => {
  it('gives the newest migration a timestamp after every existing migration', () => {
    const newestMigration = journal.entries.at(-1);
    const latestExistingWhen = Math.max(...journal.entries.slice(0, -1).map((entry) => entry.when));

    expect(newestMigration?.when).toBeGreaterThan(latestExistingWhen);
  });

  it('creates every table declared in the ORM schema across the whole chain', () => {
    const chainSql = journal.entries
      .map((entry) => readFileSync(resolve(drizzleDirectory, `${entry.tag}.sql`), 'utf8'))
      .join('\n');

    for (const table of [
      'users',
      'businesses',
      'verifications',
      'challenges',
      'challenge_views',
      'applications',
      'orders',
      'payments',
      'files',
      'notifications',
      'ad_products',
      'ads',
      'teams',
      'team_members',
      'bookmarks',
      'payment_cards',
      'inquiries',
      'certificates',
      'reports',
      'admin_settings',
      'outbox_events',
      'billing_auth_attempts',
      'ad_event_counters',
      'email_send_states',
    ]) {
      expect(chainSql).toMatch(new RegExp(`CREATE TABLE (?:IF NOT EXISTS )?"${table}"`));
    }
  });

  it('0015_add_ad_event_counters stores privacy-safe hourly ad aggregates', () => {
    const tag = journal.entries[15]?.tag;
    expect(tag).toBe('0015_add_ad_event_counters');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "ad_event_counters"');
    expect(sql).toContain('ad_event_counters_ad_bucket_unique');
    expect(sql).toContain('ad_event_counters_ad_id_ads_id_fk');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });

  it('has no orphan migration files outside the journal chain', () => {
    const sqlFiles = readdirSync(drizzleDirectory).filter((file) => file.endsWith('.sql'));
    const journalTags = new Set(journal.entries.map((entry) => `${entry.tag}.sql`));
    expect(sqlFiles.sort()).toEqual([...journalTags].sort());
  });
});

describe('0006_schema_contract_completion migration', () => {
  it('closes the remaining ORM contract gaps without destructive DDL', () => {
    const tag = journal.entries[6]?.tag;
    expect(tag).toBe('0006_schema_contract_completion');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "suspended" boolean');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "requested_bucket" varchar(20)');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "challenge_views"');
    expect(sql).toContain('CREATE INDEX IF NOT EXISTS "challenge_views_challenge_id_idx"');
    expect(sql).toContain('ALTER TABLE "ad_products" ALTER COLUMN "id" TYPE varchar(50)');
    expect(sql).toContain('ALTER TABLE "ads" ALTER COLUMN "product_id" TYPE varchar(50)');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "ad_number" serial');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "form_answers" jsonb');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "type" varchar(50)');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "leader_role" varchar(50)');
    expect(sql).not.toMatch(/DROP TABLE/);
    expect(sql).not.toMatch(/DROP COLUMN/);
  });
});

describe('0007_jsonb_column_defaults migration', () => {
  it('backfills and constrains the jsonb columns left nullable by 0004_nasty_switch', () => {
    const tag = journal.entries[7]?.tag;
    expect(tag).toBe('0007_jsonb_column_defaults');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');

    for (const [table, column, defaultValue] of [
      ['users', 'stacks', "'[]'::jsonb"],
      ['users', 'badges', "'[]'::jsonb"],
      ['users', 'external_links', "'[]'::jsonb"],
      ['users', 'award_history', "'[]'::jsonb"],
      ['users', 'interests', "'[]'::jsonb"],
      ['users', 'notification_settings', "'{}'::jsonb"],
      ['businesses', 'content_blocks', "'[]'::jsonb"],
      ['applications', 'teammates', "'[]'::jsonb"],
    ] as const) {
      expect(sql).toContain(
        `UPDATE "${table}" SET "${column}" = ${defaultValue} WHERE "${column}" IS NULL`,
      );
      expect(sql).toContain(
        `ALTER TABLE "${table}" ALTER COLUMN "${column}" SET DEFAULT ${defaultValue}`,
      );
      expect(sql).toContain(`ALTER TABLE "${table}" ALTER COLUMN "${column}" SET NOT NULL`);
    }

    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0008_drop_users_status migration', () => {
  it('drops the dead users status column without touching other tables', () => {
    const tag = journal.entries[8]?.tag;
    expect(tag).toBe('0008_drop_users_status');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('DROP COLUMN IF EXISTS "status"');
    expect(sql).not.toMatch(/DROP TABLE/);
  });
});

describe('0009_payments_order_id_unique migration', () => {
  it('enforces one payment row per order without touching other tables', () => {
    const tag = journal.entries[9]?.tag;
    expect(tag).toBe('0009_payments_order_id_unique');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS "payments_order_id_unique" ON "payments"',
    );
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0010_payments_refunded_amount migration', () => {
  it('adds the cumulative refund tracking column without destructive DDL', () => {
    const tag = journal.entries[10]?.tag;
    expect(tag).toBe('0010_payments_refunded_amount');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain(
      'ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "refunded_amount" integer DEFAULT 0 NOT NULL',
    );
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0011_add_outbox_events migration', () => {
  it('creates the outbox_events table for the outbox pattern', () => {
    const tag = journal.entries[11]?.tag;
    expect(tag).toBe('0011_add_outbox_events');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "outbox_events"');
    expect(sql).toContain('"event_type" varchar(50) NOT NULL');
    expect(sql).toContain('"payload" jsonb NOT NULL');
    expect(sql).toContain('"status" varchar(20) DEFAULT \'pending\' NOT NULL');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0012_add_naver_auth migration', () => {
  it('adds the Naver OAuth identity column without destructive DDL', () => {
    const tag = journal.entries[12]?.tag;
    expect(tag).toBe('0012_add_naver_auth');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "naver_subject"');
    expect(sql).toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS "users_naver_subject_unique" ON "users" ("naver_subject")',
    );
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0013_billing_auth_attempts migration', () => {
  it('creates the billing authorization attempt ledger without destructive DDL', () => {
    const tag = journal.entries[13]?.tag;
    expect(tag).toBe('0013_billing_auth_attempts');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "billing_auth_attempts"');
    expect(sql).toContain('"auth_key_hash" varchar(64) NOT NULL');
    expect(sql).toContain('"card_id" uuid');
    expect(sql).toContain('billing_auth_attempts_auth_key_hash_unique');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0014_team_recruitment_details migration', () => {
  it('adds the team recruitment survey columns without destructive DDL', () => {
    const tag = journal.entries[14]?.tag;
    expect(tag).toBe('0014_team_recruitment_details');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "introduction" text');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "preferred" varchar(200)');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "etc" varchar(200)');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0016_team_member_chat_link migration', () => {
  it('adds the applicant chat link column without destructive DDL', () => {
    const tag = journal.entries[16]?.tag;
    expect(tag).toBe('0016_team_member_chat_link');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "chat_link" varchar(500)');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0017_biz_signup_contract migration', () => {
  it('adds the biz signup columns and contact verification table without destructive DDL', () => {
    const tag = journal.entries[17]?.tag;
    expect(tag).toBe('0017_biz_signup_contract');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "username" varchar(50)');
    expect(sql).toContain('"users_username_unique" UNIQUE("username")');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "phone_verified_at" timestamp');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "terms_agreements" jsonb');
    expect(sql).toContain('ALTER COLUMN "registration_number" DROP NOT NULL');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "contact_verifications"');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0018_add_challenges_recruit_method migration', () => {
  it('adds the exposure-boost column idempotently with an external backfill default', () => {
    const tag = journal.entries[18]?.tag;
    expect(tag).toBe('0018_add_challenges_recruit_method');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain(
      `ADD COLUMN IF NOT EXISTS "recruit_method" varchar(20) DEFAULT 'external' NOT NULL`,
    );
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0019_email_send_states migration', () => {
  it('creates the SES send-state idempotency table without destructive DDL', () => {
    const tag = journal.entries[19]?.tag;
    expect(tag).toBe('0019_email_send_states');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "email_send_states"');
    expect(sql).toContain('"outbox_event_id" uuid NOT NULL');
    expect(sql).toContain('email_send_states_outbox_event_id_unique');
    expect(sql).toContain('email_send_states_outbox_event_id_outbox_events_id_fk');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0020_add_kakao_auth migration', () => {
  it('adds the Kakao OAuth identity column without destructive DDL', () => {
    const tag = journal.entries[20]?.tag;
    expect(tag).toBe('0020_add_kakao_auth');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "kakao_subject"');
    expect(sql).toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS "users_kakao_subject_unique" ON "users" ("kakao_subject")',
    );
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0024_add_challenges_recruit_url migration', () => {
  it('adds the external recruit link column without destructive DDL', () => {
    const tag = journal.entries[24]?.tag;
    expect(tag).toBe('0024_add_challenges_recruit_url');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "recruit_url" varchar(2048)');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0027_add_challenges_application_form migration', () => {
  it('adds the biz application-form jsonb column without destructive DDL', () => {
    const tag = journal.entries[27]?.tag;
    expect(tag).toBe('0027_add_challenges_application_form');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain(
      'ALTER TABLE "challenges" ADD COLUMN IF NOT EXISTS "application_form" jsonb',
    );
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('ORM column coverage', () => {
  it('mentions every column declared in the ORM schema somewhere in the chain', () => {
    const chainSql = journal.entries
      .map((entry) => readFileSync(resolve(drizzleDirectory, `${entry.tag}.sql`), 'utf8'))
      .join('\n');

    for (const exported of Object.values(schema)) {
      if (!(exported instanceof Table)) continue;
      const { name: tableName, columns } = getTableConfig(exported);
      for (const column of columns) {
        expect(chainSql, `${tableName}.${column.name}`).toContain(`"${column.name}"`);
      }
    }
  });
});

describe('0035_users_email_lower_unique migration', () => {
  it('adds a case-insensitive unique index on users.email without destructive DDL', () => {
    const tag = journal.entries[35]?.tag;
    expect(tag).toBe('0035_users_email_lower_unique');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS "users_email_lower_unique" ON "users" (lower("email"))',
    );
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0037_privileged_account_mfa migration', () => {
  it('creates the 2FA tables (TOTP·패스키·복구 코드·challenge) without destructive DDL', () => {
    const tag = journal.entries[37]?.tag;
    expect(tag).toBe('0037_privileged_account_mfa');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    for (const table of [
      'user_totp_credentials',
      'user_passkey_credentials',
      'user_mfa_recovery_codes',
      'user_mfa_challenges',
    ]) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS "${table}"`);
    }
    // TOTP 시크릿은 암호문만 저장하고 복구 코드는 해시만 저장한다(평문 컬럼 없음).
    expect(sql).toContain('"secret_ciphertext" text NOT NULL');
    expect(sql).toContain('"code_hash" text NOT NULL');
    expect(sql).toContain('"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE');
    expect(sql).toContain('CREATE INDEX IF NOT EXISTS "user_mfa_challenges_user_id_idx"');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0023_challenge_filter_meta migration', () => {
  it('adds the explore filter columns without destructive DDL', () => {
    const tag = journal.entries[23]?.tag;
    expect(tag).toBe('0023_challenge_filter_meta');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "targets" text[]');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "organizer_type" varchar(30)');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "prize_amount" integer');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0028_user_profile_image migration', () => {
  it('adds the users.profile_image_file_id column without destructive DDL', () => {
    const tag = journal.entries[28]?.tag;
    expect(tag).toBe('0028_user_profile_image');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain(
      'ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "profile_image_file_id" uuid',
    );
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0030_user_bio migration', () => {
  it('adds the nullable profile bio column without destructive DDL', () => {
    const tag = journal.entries[30]?.tag;
    expect(tag).toBe('0030_user_bio');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "bio" varchar(100)');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)|NOT NULL/);
  });
});

describe('0032_payments_refund_retry migration', () => {
  it('adds the refund retry bookkeeping columns without destructive DDL', () => {
    const tag = journal.entries[32]?.tag;
    expect(tag).toBe('0032_payments_refund_retry');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain(
      'ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "refund_retry_count" integer DEFAULT 0 NOT NULL',
    );
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "refund_retried_at" timestamp');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0038_challenge_posting_fields migration', () => {
  it('relaxes capacity and adds posting columns without destructive DDL', () => {
    const tag = journal.entries[38]?.tag;
    expect(tag).toBe('0038_challenge_posting_fields');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ALTER COLUMN "capacity" DROP NOT NULL');
    for (const column of [
      'event_start_date',
      'event_end_date',
      'host',
      'supervisor',
      'sponsor',
      'supporter',
      'target_other',
      'attachments',
      'preserve_original',
    ]) {
      expect(sql).toContain(`ADD COLUMN IF NOT EXISTS "${column}"`);
    }
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
    expect(journal.entries[38]!.when).toBeGreaterThan(journal.entries[37]!.when);
  });
});

describe('0039_certificate_file_ids migration', () => {
  it('adds file_ids and backfills it from file_id without destructive DDL', () => {
    const tag = journal.entries[39]?.tag;
    expect(tag).toBe('0039_certificate_file_ids');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "file_ids" jsonb');
    expect(sql).toContain('jsonb_build_array("file_id")');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
    expect(journal.entries[39]!.when).toBeGreaterThan(journal.entries[38]!.when);
  });
});

describe('0040_business_auto_verified migration', () => {
  it('defaults businesses to verified and approves pending/rejected rows without destructive DDL', () => {
    const tag = journal.entries[40]?.tag;
    expect(tag).toBe('0040_business_auto_verified');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ALTER COLUMN "verification_status" SET DEFAULT \'verified\'');
    expect(sql).toContain("IN ('pending', 'rejected')");
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "nts_result" varchar(20)');
    expect(sql).toContain('UPDATE "verifications" SET "status" = \'verified\'');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
    expect(journal.entries[40]!.when).toBeGreaterThan(journal.entries[39]!.when);
  });
});

describe('0041_challenge_thumbnail_file migration', () => {
  it('adds an optional thumbnail reference without destructive DDL', () => {
    const tag = journal.entries[41]?.tag;
    expect(tag).toBe('0041_challenge_thumbnail_file');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "thumbnail_file_id" uuid');
    expect(sql).toContain('REFERENCES "files"("id") ON DELETE SET NULL');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
    expect(journal.entries[41]!.when).toBeGreaterThan(journal.entries[40]!.when);
  });
});

describe('0042_team_member_form_answers migration', () => {
  it('adds the team application answer snapshot column without destructive DDL', () => {
    const tag = journal.entries[42]?.tag;
    expect(tag).toBe('0042_team_member_form_answers');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "form_answers" jsonb');
    expect(sql).toContain("NOT NULL DEFAULT '[]'::jsonb");
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
    expect(journal.entries[42]!.when).toBeGreaterThan(journal.entries[41]!.when);
  });
});

describe('0043_business_map_location migration', () => {
  it('adds nullable map coordinate columns to businesses without destructive DDL', () => {
    const tag = journal.entries[43]?.tag;
    expect(tag).toBe('0043_business_map_location');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "map_latitude" double precision');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "map_longitude" double precision');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
    expect(journal.entries[43]!.when).toBeGreaterThan(journal.entries[42]!.when);
  });
});

describe('0044_refund_requests migration', () => {
  it('creates refund_requests with a one-open-request-per-order index without destructive DDL', () => {
    const tag = journal.entries[44]?.tag;
    expect(tag).toBe('0044_refund_requests');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "refund_requests"');
    expect(sql).toContain('CREATE UNIQUE INDEX IF NOT EXISTS "refund_requests_open_order_unique"');
    expect(sql).toContain(`WHERE "status" = 'requested'`);
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
    expect(journal.entries[44]!.when).toBeGreaterThan(journal.entries[43]!.when);
  });
});

describe('0045_design_product_orders migration', () => {
  it('adds a nullable design_product column to orders without destructive DDL', () => {
    const tag = journal.entries[45]?.tag;
    expect(tag).toBe('0045_design_product_orders');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "design_product" varchar(30)');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
    expect(journal.entries[45]!.when).toBeGreaterThan(journal.entries[44]!.when);
  });
});

describe('0046_payments_provider_key_unique migration', () => {
  it('adds a unique (provider, provider_payment_key) index without destructive DDL', () => {
    const tag = journal.entries[46]?.tag;
    expect(tag).toBe('0046_payments_provider_key_unique');
    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS "payments_provider_payment_key_unique"',
    );
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
    expect(journal.entries[46]!.when).toBeGreaterThan(journal.entries[45]!.when);
  });
});

describe('0047_core_foreign_key_indexes migration', () => {
  const tag = journal.entries[47]?.tag;
  const sql = () => readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');

  it('is registered after 0046 without destructive or non-transactional DDL', () => {
    expect(tag).toBe('0047_core_foreign_key_indexes');
    expect(sql()).not.toMatch(/DROP /);
    // drizzle migrator는 트랜잭션 안에서 실행하므로 CONCURRENTLY는 실패한다.
    expect(sql()).not.toMatch(/INDEX CONCURRENTLY/);
    expect(journal.entries[47]!.when).toBeGreaterThan(journal.entries[46]!.when);
  });

  it.each([
    ['applications', schema.applications],
    ['orders', schema.orders],
    ['teams', schema.teams],
    ['ads', schema.ads],
  ])('indexes every foreign key of %s in both the schema and the migration', (name, table) => {
    const { foreignKeys, indexes } = getTableConfig(table);
    const foreignKeyColumns = foreignKeys.map((key) => key.reference().columns[0]!.name).sort();
    const indexedColumns = indexes.map(
      (index) => (index.config.columns[0] as { name: string }).name,
    );

    expect(foreignKeyColumns.length).toBeGreaterThan(0);
    expect(indexedColumns.sort()).toEqual(foreignKeyColumns);
    // 0047 이후 추가된 외래 키(ads.challenge_id)는 해당 마이그레이션에서 인덱스를 만든다.
    const later = readFileSync(resolve(drizzleDirectory, '0063_ads_challenge_id.sql'), 'utf8');
    for (const column of foreignKeyColumns) {
      expect(sql() + later).toContain(
        `CREATE INDEX IF NOT EXISTS "${name}_${column}_idx" ON "${name}" ("${column}");`,
      );
    }
  });

  it.each([
    ['businesses', 'owner_user_id', schema.businesses],
    ['challenges', 'business_id', schema.challenges],
    ['verifications', 'business_id', schema.verifications],
    ['team_members', 'user_id', schema.teamMembers],
    ['bookmarks', 'challenge_id', schema.bookmarks],
  ])('indexes %s.%s in both the schema and the migration', (name, column, table) => {
    const indexedColumns = getTableConfig(table).indexes.map(
      (index) => (index.config.columns[0] as { name: string }).name,
    );

    expect(indexedColumns).toContain(column);
    expect(sql()).toContain(
      `CREATE INDEX IF NOT EXISTS "${name}_${column}_idx" ON "${name}" ("${column}");`,
    );
  });
});

describe('0054_challenge_fee_payment migration', () => {
  it('adds the fee payment method and bank/link columns without destructive DDL', () => {
    const tag = journal.entries[54]?.tag;
    expect(tag).toBe('0054_challenge_fee_payment');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain(
      `ADD COLUMN IF NOT EXISTS "fee_payment_method" varchar(20) DEFAULT 'semochall' NOT NULL`,
    );
    for (const column of ['fee_bank_name', 'fee_account_number', 'fee_account_holder']) {
      expect(sql).toContain(`ADD COLUMN IF NOT EXISTS "${column}" varchar(50)`);
    }
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "fee_payment_url" varchar(2048)');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0057_challenge_updated_at migration', () => {
  it('adds challenges.updated_at backfilled from created/published time without destructive DDL', () => {
    const tag = journal.entries[57]?.tag;
    expect(tag).toBe('0057_challenge_updated_at');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "updated_at" timestamp');
    expect(sql).toContain('GREATEST("created_at", "published_at")');
    expect(sql).toContain('ALTER COLUMN "updated_at" SET DEFAULT now()');
    expect(sql).toContain('ALTER COLUMN "updated_at" SET NOT NULL');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0058_challenge_public_no migration', () => {
  it('adds a unique sequential public number backfilled in creation order without destructive DDL', () => {
    const tag = journal.entries[58]?.tag;
    expect(tag).toBe('0058_challenge_public_no');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "public_no" integer');
    expect(sql).toContain('ORDER BY "created_at", "id"');
    expect(sql).toContain('ALTER COLUMN "public_no" SET NOT NULL');
    expect(sql).toContain('ADD GENERATED BY DEFAULT AS IDENTITY');
    expect(sql).toContain('CREATE UNIQUE INDEX IF NOT EXISTS "challenges_public_no_unique"');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0059_inquiry_email migration', () => {
  it('adds a nullable inquiry email without destructive DDL', () => {
    const tag = journal.entries[59]?.tag;
    expect(tag).toBe('0059_inquiry_email');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "email" varchar(254);');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0060_challenge_views_user_id migration', () => {
  it('adds a nullable user_id and history index to challenge_views without destructive DDL', () => {
    const tag = journal.entries[60]?.tag;
    expect(tag).toBe('0060_challenge_views_user_id');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "user_id" uuid');
    expect(sql).toContain('ON DELETE SET NULL');
    expect(sql).toContain('CREATE INDEX IF NOT EXISTS "challenge_views_user_created_idx"');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});

describe('0061_challenge_homepage_url migration', () => {
  it('adds a nullable homepage_url to challenges without destructive DDL', () => {
    const tag = journal.entries[61]?.tag;
    expect(tag).toBe('0061_challenge_homepage_url');

    const sql = readFileSync(resolve(drizzleDirectory, `${tag}.sql`), 'utf8');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "homepage_url" varchar(2048);');
    expect(sql).not.toMatch(/DROP (?:TABLE|COLUMN)/);
  });
});
