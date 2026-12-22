import { PROMOTION_COPIES } from './promotion-email.js';

/** 시트의 "적용된 탭" 값 → 공고 분야(challenge-themes.ts의 slug). */
const THEME_BY_TAB: Record<string, string> = {
  '기획/아이디어': 'planning-idea',
  '광고/마케팅': 'marketing',
  '미디어/콘텐츠': 'video-photo',
  '디자인/예술': 'design',
  '문학/학술': 'literature',
  '스포츠/e-스포츠': 'sports',
  'IT/과학': 'it',
  '창업/취업': 'startup-career',
  '강연/교육': 'lecture',
  '생활/사회': 'lifestyle',
  '글로벌/어린이': 'global',
  대외활동: 'extracurricular',
};

const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
const REQUIRED_COLUMNS = ['문의 이메일', '접수 마감', '이메일 전송여부', '적용된 탭'] as const;

export interface PromotionRecipient {
  email: string;
  theme: string;
}

/** 따옴표 안의 쉼표·줄바꿈·이중 따옴표를 처리하는 CSV 파서(RFC 4180). */
export function parseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i]!;
    if (quoted) {
      if (char !== '"') field += char;
      else if (input[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') field += char;
  }
  if (field || row.length > 0) rows.push([...row, field]);
  return rows;
}

/**
 * 연락처 시트에서 보낼 주소를 마감이 가까운 순으로 고른다. 주소는 중복 없이 한 번만 나온다.
 * 마감일이 없거나 지난 공고, 분야를 모르는 공고, 전송여부가 TRUE인 주소는 뺀다.
 */
export function selectPromotionRecipients(csv: string, today: string): PromotionRecipient[] {
  const rows = parseCsv(csv);
  const headerIndex = rows.findIndex((row) => REQUIRED_COLUMNS.every((name) => row.includes(name)));
  const header = rows[headerIndex];
  // 열 이름이 바뀌면 엉뚱한 대상에게 보내지 않도록 멈춘다.
  if (!header) throw new Error('Promotion sheet header not found');
  const [emailAt, deadlineAt, sentAt, tabAt] = REQUIRED_COLUMNS.map((name) => header.indexOf(name));

  const excluded = new Set<string>();
  const candidates: Array<PromotionRecipient & { deadline: string }> = [];
  let hasDeadline = false;
  let hasReadableDeadline = false;
  for (const row of rows.slice(headerIndex + 1)) {
    const emails = (row[emailAt!] ?? '')
      .split(/[|,;\s]+/)
      .map((value) => value.toLowerCase())
      .filter((value) => EMAIL_PATTERN.test(value));
    if (row[sentAt!]?.trim().toUpperCase() === 'TRUE') {
      for (const email of emails) excluded.add(email);
      continue;
    }
    // 한 공고에 주소가 여러 개면 첫 주소에만 보낸다.
    const email = emails[0];
    const deadline = row[deadlineAt!]?.trim() ?? '';
    const theme = THEME_BY_TAB[row[tabAt!]?.trim() ?? ''];
    const isReadable = /^\d{4}-\d{2}-\d{2}$/.test(deadline);
    if (deadline) hasDeadline = true;
    if (isReadable) hasReadableDeadline = true;
    if (!email || !theme || !isReadable || deadline < today) continue;
    if (!PROMOTION_COPIES.some((copy) => copy.themes.includes(theme))) continue;
    candidates.push({ email, theme, deadline });
  }

  // 시트의 날짜 표시 형식이 바뀌면 대상이 0명이 되므로, 조용히 멈추지 않고 오류를 남긴다.
  if (hasDeadline && !hasReadableDeadline) {
    throw new Error('Promotion sheet deadline format is not YYYY-MM-DD');
  }

  const recipients = new Map<string, PromotionRecipient>();
  for (const { email, theme } of candidates.sort((a, b) => a.deadline.localeCompare(b.deadline))) {
    if (!excluded.has(email) && !recipients.has(email)) recipients.set(email, { email, theme });
  }
  return [...recipients.values()];
}
