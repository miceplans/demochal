'use client';
import styled from '@emotion/styled';
import { UserShell, Content } from '@/components/common/UserShell';
import { Stack, Title, Heading, Icon } from '@/components/common/Primitives';
import legalCopy from '@/data/design-copy.json';
import { colors as c, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { buildLegalSections } from '../Mypage';

type LegalCopyKey =
  | 'privacy'
  | 'terms'
  | 'termsBz'
  | 'youthProtection'
  | 'advertisingPolicy'
  | 'refundPolicy'
  | 'refundPolicyBz'
  | 'privacyConsent'
  | 'businessInfoConsent'
  | 'marketingConsent'
  | 'applicationConsent';

const LEGAL_DOCS = {
  privacy: { copyKey: 'privacy', title: '개인정보처리방침' },
  terms: { copyKey: 'terms', title: '이용약관' },
  // bz(광고 상품·KCP 네이버페이) 호스트 전용 문서. 그 외(세모챌·biz)는 광고 상품이 없는 기본 문서를 쓴다.
  'terms-bz': { copyKey: 'termsBz', title: '이용약관' },
  'youth-protection': { copyKey: 'youthProtection', title: '청소년 보호 정책' },
  'advertising-policy': { copyKey: 'advertisingPolicy', title: '광고 운영 정책' },
  'refund-policy': { copyKey: 'refundPolicy', title: '환불 정책' },
  'refund-policy-bz': { copyKey: 'refundPolicyBz', title: '환불 정책' },
  'privacy-consent': { copyKey: 'privacyConsent', title: '개인정보 수집·이용 동의' },
  'business-info-consent': {
    copyKey: 'businessInfoConsent',
    title: '기관회원 정보 수집·이용 동의',
  },
  'marketing-consent': { copyKey: 'marketingConsent', title: '마케팅 정보 수신 동의' },
  'application-consent': { copyKey: 'applicationConsent', title: '개인정보 제3자 제공 동의' },
} as const satisfies Record<string, { copyKey: LegalCopyKey; title: string }>;

export type LegalKind = keyof typeof LEGAL_DOCS;

export const legalTitle = (kind: LegalKind) => LEGAL_DOCS[kind].title;

/**
 * 약관 문서 본문(제목·서문·조항). 페이지(LegalPageBody)와 가입 동의 팝업이 함께 쓴다.
 * 팝업은 헤더에 제목이 있으므로 `hideTitle`로 문서 제목을 뺀다.
 */
export function LegalDocument({
  kind,
  hideTitle = false,
}: {
  kind: LegalKind;
  hideTitle?: boolean;
}) {
  const paragraphs = (legalCopy as Record<LegalCopyKey, string[]>)[LEGAL_DOCS[kind].copyKey];
  // Data shape: [title, intro, heading, body?, heading, body?, ...] — a heading
  // (조/장) isn't always followed by a body: chapter dividers like "제1장 총칙"
  // sit directly before the next heading with no body of their own.
  const [title, intro, ...articles] = paragraphs;
  const sections = buildLegalSections(articles);
  return (
    <Stack gap={24}>
      {!hideTitle && <LegalTitle>{title}</LegalTitle>}
      <LegalIntro>{intro}</LegalIntro>
      {sections.map((s, i) => (
        <section key={i}>
          <LegalHeading chapter={s.isChapter}>
            {!s.isChapter && (
              <Icon src="/assets/icons/bullet-icon.webp" width={8} height={23} alt="" />
            )}
            {s.heading}
          </LegalHeading>
          {s.body && <LegalBody>{s.body}</LegalBody>}
        </section>
      ))}
    </Stack>
  );
}

export function LegalPageBody({ kind }: { kind: LegalKind }) {
  return (
    <Content>
      <LegalDocument kind={kind} />
    </Content>
  );
}

export function LegalPage({ kind }: { kind: LegalKind }) {
  return (
    <UserShell title={LEGAL_DOCS[kind].title}>
      <LegalPageBody kind={kind} />
    </UserShell>
  );
}

// Styles are kept together at the bottom so page behavior and layout definitions remain separate.
const LegalTitle = styled(Title)({
  fontSize: mobileFontSize(32),
  fontWeight: 700,
  lineHeight: 'normal',
  color: c.gray900,
});
const LegalIntro = styled.p({ ...textStyle.body, color: c.gray700, whiteSpace: 'pre-wrap' });
const LegalHeading = styled(Heading)<{ chapter: boolean }>(({ chapter }) => ({
  ...textStyle.h1_2,
  color: c.gray900,
  marginBottom: 8,
  display: 'flex',
  alignItems: 'center',
  gap: chapter ? 0 : 12,
}));
const LegalBody = styled.p({ ...textStyle.body, color: c.gray900, whiteSpace: 'pre-line' });
