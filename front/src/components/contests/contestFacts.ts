import type { generated } from '@semochal/api-client';
import { challengeEligibility } from '@/lib/challenge';
import { splitCategories } from '@/lib/categories';
import { normalizeTopic } from '@/lib/topics';
import { formatFeeAccount, hasDirectFeePayment } from './FeePaymentNotice';
import { formatDate, formatDateTime, toSafeHttpUrl } from './ContestDetailPage.logic';

type SummaryRow = { label: string; value: string; href?: string };

export function contestFacts(challenge: generated.getChallengeResponse200['data'] | undefined) {
  const externalUrl = toSafeHttpUrl(challenge?.recruitUrl);
  const eventPeriod = challenge
    ? [
        formatDate(challenge.eventStartDate ?? undefined),
        formatDate(challenge.eventEndDate ?? undefined),
      ]
        .filter(Boolean)
        .join(' ~ ')
    : '';
  const detail = challenge
    ? {
        title: challenge.title ?? '',
        org: challenge.host || challenge.organizer || '',
        eligibility: challengeEligibility(challenge, '-'),
        period: [formatDateTime(challenge.startDate), formatDateTime(challenge.endDate)]
          .filter(Boolean)
          .join(' ~ '),
        deadline: formatDate(challenge.endDate) || '-',
      }
    : { title: '', org: '', period: '', deadline: '-', eligibility: '-' };
  // 대회 요약 — 비즈가 입력한 기관·상금·모집·링크·문의 정보를 모두 보여 준다.
  const feePaymentUrl = toSafeHttpUrl(challenge?.feePaymentUrl);
  const homepageUrl = toSafeHttpUrl(challenge?.homepageUrl);
  const summaryRows: SummaryRow[] = challenge
    ? [
        ...(detail.org ? [{ label: '주최', value: detail.org }] : []),
        ...(challenge.organizerType
          ? [{ label: '주최기관 유형', value: challenge.organizerType }]
          : []),
        { label: '마감일', value: detail.deadline },
        ...(challenge.prizeAmount
          ? [{ label: '총 상금', value: `${challenge.prizeAmount.toLocaleString('ko-KR')}만원` }]
          : []),
        {
          label: '참가비',
          value:
            challenge.price === undefined
              ? '-'
              : challenge.price > 0
                ? `${challenge.price.toLocaleString('ko-KR')}원${
                    challenge.feePaymentMethod === 'bank_transfer'
                      ? ' (계좌 입금)'
                      : challenge.feePaymentMethod === 'external_link'
                        ? ' (자체 결제 링크)'
                        : ''
                  }`
                : '무료',
        },
        { label: '분야', value: challenge.category ?? '-' },
        { label: '주제', value: (challenge.topics ?? []).map(normalizeTopic).join(', ') || '-' },
        ...(eventPeriod ? [{ label: '행사 기간', value: eventPeriod }] : []),
        ...(challenge.supervisor ? [{ label: '주관', value: challenge.supervisor }] : []),
        ...(challenge.sponsor ? [{ label: '협찬', value: challenge.sponsor }] : []),
        ...(challenge.supporter ? [{ label: '후원', value: challenge.supporter }] : []),
        ...(challenge.recruitMethod
          ? [
              {
                label: '모집방법',
                value:
                  challenge.recruitMethod === 'seMOchall' ? '세모챌 내 신청' : '외부 링크 신청',
              },
            ]
          : []),
        ...(challenge.recruitUrl
          ? [{ label: '신청 링크', value: challenge.recruitUrl, href: externalUrl }]
          : []),
        ...(challenge.feePaymentUrl
          ? [{ label: '참가비 결제 링크', value: challenge.feePaymentUrl, href: feePaymentUrl }]
          : []),
        ...(challenge.homepageUrl
          ? [{ label: '홈페이지', value: challenge.homepageUrl, href: homepageUrl }]
          : []),
        ...(challenge.inquiryContact
          ? [{ label: '문의 연락처', value: challenge.inquiryContact }]
          : []),
      ]
    : [];
  // 헤더 정보 — 비즈가 공고 등록 때 입력한 항목을 보여 준다(빈 값은 생략, 소개는 본문에만).
  // 주최는 제목 아래, 마감일은 접수기간에 이미 있고 행사 기간은 접수기간 바로 뒤에 붙여 요약 행에서 뺀다.
  const factRows: SummaryRow[] = challenge
    ? [
        { label: '자격 / 대상', value: detail.eligibility },
        { label: '접수기간', value: detail.period },
        ...(eventPeriod ? [{ label: '행사 기간', value: eventPeriod }] : []),
        ...summaryRows
          .filter(
            ({ label, value }) =>
              !['주최', '마감일', '행사 기간'].includes(label) && value && value !== '-',
          )
          .map((row) =>
            row.label === '분야' ? { ...row, value: splitCategories(row.value).join(', ') } : row,
          ),
        ...(hasDirectFeePayment(challenge) && challenge.feePaymentMethod === 'bank_transfer'
          ? [
              {
                label: '납부 계좌',
                value: formatFeeAccount(challenge),
              },
            ]
          : []),
        ...((challenge.hashtags ?? []).length
          ? [{ label: '해시태그', value: (challenge.hashtags ?? []).join(' ') }]
          : []),
        ...((challenge.attachments ?? []).length
          ? [
              {
                label: '첨부파일',
                value: (challenge.attachments ?? []).map((file) => file.name).join(', '),
              },
            ]
          : []),
      ]
    : [];

  return {
    title: detail.title,
    org: detail.org,
    period: detail.period,
    externalUrl,
    eventPeriod,
    summaryRows,
    factRows,
  };
}
