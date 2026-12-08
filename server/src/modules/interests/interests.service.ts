import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../db/drizzle.provider.js';
import { users } from '../../db/schema.js';
import { surveyInterests } from '../challenges/interest-matching.js';
import type { SaveInterestsDto } from './dto/save-interests.dto.js';
import type { SaveNotificationSettingsDto } from './dto/save-notification-settings.dto.js';

@Injectable()
export class InterestsService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  // 저장한 관심분야를 먼저 유지하고, 온보딩 설문에서 선택한 관심분야 중
  // 저장 목록에 없는 값만 뒤에 붙인다. 온보딩을 완료하지 않은 사용자는 빈 배열을 유지한다.
  // 참여 목적·도전 종류는 온보딩 설문 값을 그대로 돌려준다(마이페이지 설문 결과 화면).
  async getInterests(userId: string) {
    const [user] = await this.db
      .select({
        interests: users.interests,
        onboardingSurvey: users.onboardingSurvey,
        occupation: users.occupation,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    const interests = user?.interests ?? [];
    const surveyCategories = surveyInterests(user?.onboardingSurvey);
    return {
      categories: [...new Set([...interests, ...surveyCategories])],
      purposes: surveyList(user?.onboardingSurvey, 'purposes'),
      challengeTypes: surveyList(user?.onboardingSurvey, 'challengeTypes'),
      // 온보딩 활동 원본(나이대)과 직업(신분). 활동은 이 값을 저장하기 전에 가입한 사용자에겐 없다.
      activity: surveyString(user?.onboardingSurvey, 'activity'),
      occupation: user?.occupation ?? null,
    };
  }

  async saveInterests(userId: string, dto: SaveInterestsDto) {
    const surveyPatch: Record<string, string[]> = {};
    if (dto.purposes) surveyPatch.purposes = dto.purposes;
    if (dto.challengeTypes) surveyPatch.challengeTypes = dto.challengeTypes;
    const patchSurvey = Object.keys(surveyPatch).length > 0;
    await this.db
      .update(users)
      .set({
        interests: dto.categories,
        // 설문을 아직 안 한 사용자(null)는 그대로 둔다 — null이 아니게 되면 온보딩 완료로 취급된다.
        ...(patchSurvey
          ? {
              onboardingSurvey: sql`case when ${users.onboardingSurvey} is null then null else ${users.onboardingSurvey} || ${JSON.stringify(surveyPatch)}::jsonb end`,
            }
          : {}),
      })
      .where(eq(users.id, userId));
    return { categories: dto.categories, ...surveyPatch };
  }

  // The client contract wraps each setting as { enabled }, but the stored
  // jsonb is a flat Record<string, boolean>.
  async saveNotificationSettings(userId: string, dto: SaveNotificationSettingsDto) {
    this.assertSettingsShape(dto);
    const flattened = Object.fromEntries(
      Object.entries(dto).map(([key, value]) => [key, value.enabled]),
    );
    await this.db
      .update(users)
      .set({ notificationSettings: flattened })
      .where(eq(users.id, userId));
    return flattened;
  }

  private assertSettingsShape(input: unknown): asserts input is SaveNotificationSettingsDto {
    if (typeof input !== 'object' || input === null || Array.isArray(input)) {
      throw new BadRequestException('알림 설정 형식이 올바르지 않습니다.');
    }
    for (const [key, value] of Object.entries(input)) {
      if (
        typeof value !== 'object' ||
        value === null ||
        Array.isArray(value) ||
        typeof (value as { enabled?: unknown }).enabled !== 'boolean'
      ) {
        throw new BadRequestException(`"${key}" 설정은 enabled(true/false) 값을 포함해야 합니다.`);
      }
    }
  }
}

function surveyList(survey: unknown, key: 'purposes' | 'challengeTypes'): string[] {
  if (!survey || typeof survey !== 'object') return [];
  const value = (survey as Record<string, unknown>)[key];
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

function surveyString(survey: unknown, key: 'activity'): string | null {
  if (!survey || typeof survey !== 'object') return null;
  const value = (survey as Record<string, unknown>)[key];
  return typeof value === 'string' && value ? value : null;
}
