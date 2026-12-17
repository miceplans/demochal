'use client';
import { RichDescription } from '@/components/common/RichDescription';
import { isRichHtml } from '@/lib/rich-text';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import styled from '@emotion/styled';
import { UserShell, Content } from '@/components/common/UserShell';
import {
  Button,
  DesktopOnly,
  MobileOnly,
  Muted,
  EyeIcon,
  formatCount,
  HeartIcon,
  SectionHeader,
} from '@/components/common/Primitives';
import { colors as c, mobile, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { contestHref } from '@/components/contests/contest-links';
import { ShareMenu } from '@/components/common/ShareMenu';
import { useToast } from '@/components/common/Toast';
import { isBookmarkableId, useBookmarks } from '@/features/bookmarks/useBookmarks';
import { ContestCard } from './ContestCard';
import { FeePaymentNotice, hasDirectFeePayment } from './FeePaymentNotice';
import { ChallengeInterestStats } from './ChallengeInterestStats';
import { ChallengeAwardsSection } from './ChallengeAwardsSection';
import { MoreMenu } from '@/components/common/MoreMenu';
import { TeamGrid, TeamCard } from '@/components/teams/TeamCard';
import { toTeamCard } from '@/components/teams/team-model';
import { useQueryClient } from '@tanstack/react-query';
import { generated } from '@semochal/api-client';
import type { Contest } from '@/data/user-design';
import { daysUntil, isPastDeadline } from '@/lib/date';
import { challengeEligibility } from '@/lib/challenge';
import { splitCategories } from '@/lib/categories';
import {
  buildGoogleCalendarUrl,
  formatDate,
  formatDateTime,
  splitPlainItems,
  toSafeHttpUrl,
} from './ContestDetailPage.logic';

type SummaryRow = { label: string; value: string; href?: string };

// GET /challenges/{id} 기준의 챌린지 상세. 목업 데모 상세(/contests/public-data)는 제거했다.
export function ContestDetailPage({
  teamTab = false,
  challengeId,
  renderedAt,
}: {
  teamTab?: boolean;
  challengeId: string;
  /** 서버 렌더 시각. 받으면 D-day·마감 기준 시각으로 써서 하이드레이션 결과를 서버 HTML과 맞춘다. */
  renderedAt?: number;
}) {
  const bookmarkId = challengeId;
  const { bookmarks, toggleBookmark, isToggling } = useBookmarks();
  const saved = bookmarks.some((item) => item.id === bookmarkId);
  const [applyVisible, setApplyVisible] = useState(true);
  // 상단 Intro가 화면에서 사라졌는지 — 사이드바 포스터 표시 여부를 결정한다.
  const [introInView, setIntroInView] = useState(true);
  const [posterZoomOpen, setPosterZoomOpen] = useState(false);
  const zoomTriggerRef = useRef<HTMLElement | null>(null);
  const zoomCloseRef = useRef<HTMLButtonElement | null>(null);
  const openPosterZoom = () => {
    zoomTriggerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPosterZoomOpen(true);
  };
  const closePosterZoom = () => {
    setPosterZoomOpen(false);
    zoomTriggerRef.current?.focus();
  };
  // D-day 계산 기준 시각은 마운트 시 한 번만 잡는다(렌더 중 Date.now() 호출 금지).
  const [now] = useState(() => renderedAt ?? Date.now());
  const challengeQuery = generated.useGetChallenge(challengeId);
  const challenge = challengeQuery.data?.status === 200 ? challengeQuery.data.data : undefined;
  // 상세 진입 1회 = 조회 1회. GET 상세는 SSR·캐시 재조회로도 불리므로 별도 POST로 한 번만 기록하고,
  // 응답의 누적 조회수를 캐시에 반영한다. 기록 실패는 화면을 막지 않으므로 조용히 넘긴다.
  const queryClient = useQueryClient();
  const recordView = generated.useRecordChallengeView({
    mutation: {
      onSuccess: (response, { id }) => {
        if (response.status !== 200) return;
        queryClient.setQueryData<typeof challengeQuery.data>(
          generated.getGetChallengeQueryKey(id),
          (old) =>
            old?.status === 200
              ? { ...old, data: { ...old.data, viewCount: response.data.viewCount } }
              : old,
        );
      },
      onError: () => {},
    },
  });
  const recordedViewId = useRef<string | null>(null);
  const { mutate: recordViewMutate } = recordView;
  useEffect(() => {
    if (recordedViewId.current === challengeId) return;
    recordedViewId.current = challengeId;
    recordViewMutate({ id: challengeId });
  }, [challengeId, recordViewMutate]);
  // 상세 포스터는 잘리지 않은 원본 전체를 보여 준다 — 원본이 없으면 크롭 썸네일로 대신한다.
  const posterUrl = challenge?.posterUrl ?? challenge?.thumbnailUrl ?? null;
  // 서버 포스터(없으면 플레이스홀더).
  const sidebarPoster = posterUrl;
  // 정보 탭 하단 팀 섹션과 팀모집 탭이 같은 쿼리를 공유한다.
  const { data: teamList } = generated.useListTeams({ challengeId });
  const teams = teamList?.data ?? [];
  const similarQuery = generated.useListSimilarChallenges(challengeId);
  const similar = similarQuery.data?.status === 200 ? similarQuery.data.data : [];
  const similarContests: Contest[] = similar
    .filter((item) => Boolean(item.id))
    .map((item) => ({
      id: item.id ?? '',
      publicNo: item.publicNo,
      title: item.title ?? '',
      category: item.category ?? '',
      days: daysUntil(item.endDate, now),
      closed: isPastDeadline(item.endDate, now),
      posterUrl: item.posterUrl ?? null,
      thumbnailUrl: item.thumbnailUrl ?? null,
      teams: item.teamCount,
      viewCount: item.viewCount,
      likeCount: item.bookmarkCount,
    }));
  const basePath = `/contests/${challenge?.publicNo ?? challengeId}`;
  const isExternalRecruit = challenge?.recruitMethod === 'external';
  const externalUrl = toSafeHttpUrl(challenge?.recruitUrl);
  // 자동 마감 배치 전에도 endDate가 지난 공고는 마감으로 취급한다. 상태가 먼저 closed로
  // 전환된 경우도 함께 막아 CTA와 서버의 공개 목록 기준을 일치시킨다.
  const isClosed = Boolean(
    challenge && (challenge.status === 'closed' || isPastDeadline(challenge.endDate, now)),
  );
  // 신청 API는 ?challenge=<uuid>가 있어야 실제 신청·결제 흐름으로 동작한다(ApplicationPage).
  const applyHref = `/applications/new?challenge=${encodeURIComponent(challengeId)}`;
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
        sections: [
          ...(challengeEligibility(challenge, '')
            ? [{ title: '자격 / 대상', body: challengeEligibility(challenge, '') }]
            : []),
          {
            title: '일정',
            body: [
              `접수기간: ${[formatDateTime(challenge.startDate), formatDateTime(challenge.endDate)].filter(Boolean).join(' ~ ')}`,
              ...(eventPeriod ? [`행사기간: ${eventPeriod}`] : []),
            ].join('\n'),
          },
          ...(challenge.prizeAmount
            ? [
                {
                  title: '상금',
                  body: `총상금 ${challenge.prizeAmount.toLocaleString('ko-KR')}만원`,
                },
              ]
            : []),
          ...(challenge.summary ? [{ title: '소개', body: challenge.summary }] : []),
          ...((challenge.hashtags ?? []).length
            ? [
                {
                  title: '해시태그',
                  body: (challenge.hashtags ?? []).join(' '),
                },
              ]
            : []),
          ...(challenge.inquiryContact
            ? [{ title: '문의 연락처', body: challenge.inquiryContact }]
            : []),
        ],
      }
    : // 로딩 전 자리값 — 아래 가드가 challenge 없이 본문을 렌더하지 않는다.
      { title: '', org: '', eligibility: '-', period: '', deadline: '-', sections: [] };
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
        { label: '주제', value: (challenge.topics ?? []).join(', ') || '-' },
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
                value: `${challenge.feeBankName} ${challenge.feeAccountNumber} (예금주 ${challenge.feeAccountHolder})`,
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
  const toast = useToast();
  // 첨부파일은 private 버킷이라 5분짜리 presigned URL을 받아 연다.
  const downloadAttachment = async (fileId: string) => {
    try {
      const response = await generated.getChallengeAttachmentDownload(challengeId, fileId);
      if (response.status !== 200) throw new Error('download failed');
      window.location.assign(response.data.url);
    } catch {
      toast.error('첨부파일을 내려받지 못했습니다. 잠시 후 다시 시도해 주세요.');
    }
  };
  const applyRef = useRef<HTMLDivElement>(null);
  const introRef = useRef<HTMLDivElement>(null);
  // 실제 챌린지는 로딩이 끝난 뒤에야 신청 버튼이 렌더되므로 그때 다시 관찰한다.
  const ready = Boolean(challenge);
  useEffect(() => {
    if (teamTab || !ready) return;
    const el = applyRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setApplyVisible(entry.isIntersecting));
    observer.observe(el);
    return () => observer.disconnect();
  }, [teamTab, ready]);
  // Intro가 화면에서 사라지면 사이드바에 포스터를 띄운다(상단 커버와의 중복을 피하기 위해).
  useEffect(() => {
    if (teamTab || !ready) return;
    const el = introRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setIntroInView(entry.isIntersecting));
    observer.observe(el);
    return () => observer.disconnect();
  }, [teamTab, ready]);
  // 포스터 확대 모달: Escape 닫기와 배경 스크롤 잠금.
  useEffect(() => {
    if (!posterZoomOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePosterZoom();
      // 포커스 가능한 요소가 닫기 버튼 하나뿐이므로 Tab이 배경으로 빠져나가지 않게 가둔다.
      if (event.key === 'Tab') {
        event.preventDefault();
        zoomCloseRef.current?.focus();
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [posterZoomOpen]);
  const disabledCtaStyle = { background: c.gray300, borderColor: c.gray300, color: c.white };
  // 접수기간을 종일 일정으로 채운 Google 캘린더 '일정 만들기' 화면을 새 탭으로 연다.
  const addToCalendar = () => {
    if (!challenge?.endDate) return;
    const href = buildGoogleCalendarUrl({
      title: detail.title,
      startDate: challenge.startDate,
      endDate: challenge.endDate,
      url: window.location.href,
      period: detail.period,
    });
    window.open(href, '_blank', 'noopener,noreferrer');
  };
  const applyCta = isClosed ? (
    <Button fullWidth disabled style={disabledCtaStyle}>
      참가 신청하기
    </Button>
  ) : isExternalRecruit && !externalUrl ? (
    // 외부 모집인데 링크가 비었거나 비-http(s)면 낶은 신청서로 볼 수 없으므로 막는다.
    <Button fullWidth disabled style={disabledCtaStyle} title="외부 신청 링크를 확인할 수 없습니다">
      참가 신청하기
    </Button>
  ) : isExternalRecruit && externalUrl ? (
    <a href={externalUrl} target="_blank" rel="noopener noreferrer">
      <ApplyButton as="span" fullWidth>
        참가 신청하기
      </ApplyButton>
    </a>
  ) : (
    <Link href={applyHref}>
      <ApplyButton as="span" fullWidth>
        참가 신청하기
      </ApplyButton>
    </Link>
  );
  const teamCta = isClosed ? (
    <Button tone="outline" fullWidth disabled style={disabledCtaStyle}>
      이 챌린지 팀 구하기
    </Button>
  ) : (
    <Link href={`/teams/new?challengeId=${encodeURIComponent(challengeId)}`}>
      <TeamCtaButton as="span" tone="outline" fullWidth>
        이 챌린지 팀 구하기
      </TeamCtaButton>
    </Link>
  );
  const summaryBox = (
    <Summary>
      <b>대회 요약</b>
      <dl>
        {summaryRows.map(({ label, value, href }) => {
          const categoryLabels = label === '분야' ? splitCategories(value) : [];
          return (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                {label === '분야' ? (
                  categoryLabels.length > 0 ? (
                    <SummaryTags>
                      {categoryLabels.map((category) => (
                        <SummaryTag key={category}>{category}</SummaryTag>
                      ))}
                    </SummaryTags>
                  ) : (
                    '-'
                  )
                ) : href ? (
                  <SummaryLink href={href} target="_blank" rel="noopener noreferrer">
                    {value}
                  </SummaryLink>
                ) : (
                  value
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </Summary>
  );
  if (!challenge) {
    // 로딩 중이거나 조회 실패 — 목데이터로 대신 채우지 않는다(에러 토스트는 전역 QueryCache가 띄운다).
    return (
      <UserShell title="챌린지 상세" back="/explore" backToPrevious>
        <Content>
          <Muted>
            {challengeQuery.isError ? '챌린지를 불러오지 못했어요' : '챌린지를 불러오는 중이에요'}
          </Muted>
        </Content>
      </UserShell>
    );
  }
  return (
    <UserShell title="챌린지 상세" back="/explore" backToPrevious>
      <DetailContent>
        {/* ContestHeader — 흰 배경 위에 포스터 전체(원본 비율)·제목·핵심 정보·버튼. */}
        <Intro ref={introRef}>
          <div className="intro-inner">
            <div className="cover">
              {posterUrl ? (
                <button
                  type="button"
                  className="cover-zoom"
                  aria-label="포스터 크게 보기"
                  onClick={openPosterZoom}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- 업로드·외부 URL(호스트가 환경별로 다름)이라 next/image 최적화 대상이 아니다. */}
                  <img src={posterUrl} alt="" />
                </button>
              ) : (
                <span aria-hidden="true">{detail.title.slice(0, 1)}</span>
              )}
            </div>
            <div className="intro-body">
              <div className="heading-row">
                <div className="heading">
                  <IntroTitle title={detail.title}>{detail.title}</IntroTitle>
                  {/* 주최가 등록 기업이면 그 기업의 공개 프로필로 연결한다. */}
                  {challenge.businessId ? (
                    <OrgLink href={`/businesses/${challenge.businessId}`}>{detail.org}</OrgLink>
                  ) : (
                    <span className="org">{detail.org}</span>
                  )}
                </div>
                {/* 공유·신고는 세로 점(⋮) 메뉴 안에 둔다. 공유 다이얼로그 상태는 ShareMenu가 유지한다. */}
                <ShareMenu
                  title={detail.title}
                  imageUrl={posterUrl}
                  renderTrigger={(openShare) => (
                    <MoreMenu
                      onShare={openShare}
                      reportHref={`/reports/new?targetType=challenge&targetId=${encodeURIComponent(challengeId)}`}
                    />
                  )}
                />
              </div>
              <div className="meta">
                <dl className="facts">
                  {factRows.map(({ label, value, href }) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd title={value}>
                        {href ? (
                          <SummaryLink href={href} target="_blank" rel="noopener noreferrer">
                            {value}
                          </SummaryLink>
                        ) : (
                          value
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="actions">
                  <HeaderButton
                    type="button"
                    className="primary"
                    disabled={!challenge.endDate}
                    onClick={addToCalendar}
                  >
                    캘린더에 추가
                    <span className="calendar-icon" aria-hidden="true">
                      {/* eslint-disable-next-line @next/next/no-img-element -- Figma 고정 아이콘(256px PNG를 14px 슬롯에 크롭). */}
                      <img src="/assets/icons/calendar-google.png" alt="" />
                    </span>
                  </HeaderButton>
                  <HeaderButton
                    type="button"
                    aria-pressed={saved}
                    disabled={!isBookmarkableId(bookmarkId) || isToggling}
                    title={
                      isBookmarkableId(bookmarkId) ? undefined : '데모 챌린지는 북마크할 수 없어요'
                    }
                    onClick={() => toggleBookmark(bookmarkId)}
                  >
                    <HeartIcon filled={saved} size={14} />
                    북마크
                  </HeaderButton>
                  {challenge.viewCount !== undefined && (
                    <DetailStat aria-label={`조회수 ${challenge.viewCount}회`}>
                      <EyeIcon size={14} />
                      <span aria-hidden="true">{formatCount(challenge.viewCount)}</span>
                    </DetailStat>
                  )}
                  {challenge.bookmarkCount !== undefined && (
                    <DetailStat aria-label={`하트 ${challenge.bookmarkCount}개`}>
                      <HeartIcon filled={false} size={14} />
                      <span aria-hidden="true">{formatCount(challenge.bookmarkCount)}</span>
                    </DetailStat>
                  )}
                </div>
              </div>
            </div>
          </div>
        </Intro>
        <Columns>
          <LeftMain>
            <Tabs>
              <Link href={basePath} aria-current={!teamTab ? 'page' : undefined}>
                정보
              </Link>
              <Link href={`${basePath}/teams`} aria-current={teamTab ? 'page' : undefined}>
                팀모집
              </Link>
            </Tabs>
            {teamTab ? (
              <TeamGrid>
                {teams.slice(0, 6).map((team) => (
                  <TeamCard key={team.id} team={toTeamCard(team)} />
                ))}
              </TeamGrid>
            ) : (
              <>
                <MobileOnly>{summaryBox}</MobileOnly>
                {/* Figma image 16 자리 — 공고 상세 안내(서식 HTML·이미지)를 제목 없이 본문 맨 위에 둔다. */}
                {challenge.description && (
                  <DescriptionBody aria-label="상세 안내">
                    <RichDescription
                      value={
                        isRichHtml(challenge.description)
                          ? challenge.description
                          : splitPlainItems(challenge.description)
                      }
                    />
                  </DescriptionBody>
                )}
                <InfoSections>
                  {detail.sections.map(({ title, body }) => (
                    <section key={title}>
                      <h2>{title}</h2>
                      <SectionBody>{body}</SectionBody>
                    </section>
                  ))}
                  {hasDirectFeePayment(challenge) && (
                    <section>
                      <h2>참가비 납부</h2>
                      <FeePaymentNotice challenge={challenge} />
                    </section>
                  )}
                  {(challenge.attachments ?? []).length > 0 && (
                    <section>
                      <h2>첨부파일</h2>
                      <Attachments>
                        {(challenge.attachments ?? []).map((file) => (
                          <li key={file.fileId}>
                            <button
                              type="button"
                              onClick={() => void downloadAttachment(file.fileId)}
                            >
                              {file.name}
                            </button>
                          </li>
                        ))}
                      </Attachments>
                    </section>
                  )}
                </InfoSections>
                {challengeId && <ChallengeAwardsSection challengeId={challengeId} />}
                <div ref={applyRef}>{applyCta}</div>
                <MobileOnly>{teamCta}</MobileOnly>
              </>
            )}
          </LeftMain>
          <Sidebar>
            {!teamTab && !introInView && sidebarPoster && (
              <PosterFrame type="button" aria-label="포스터 크게 보기" onClick={openPosterZoom}>
                {/* eslint-disable-next-line @next/next/no-img-element -- 업로드·외부 URL(호스트가 환경별로 다름)이라 next/image 최적화 대상이 아니다. */}
                <img src={sidebarPoster} alt={`${detail.title} 포스터`} />
              </PosterFrame>
            )}
            {!teamTab && !applyVisible && applyCta}
            {teamCta}
            {summaryBox}
          </Sidebar>
        </Columns>
        {!teamTab && <ChallengeInterestStats challengeId={challengeId} />}
        {/* 모집 중인 팀이 없으면(불러오는 중 포함) 섹션 자체를 노출하지 않는다. */}
        {!teamTab && teams.length > 0 && (
          <section style={{ marginTop: 60 }}>
            <SectionHeader
              title="모집 중인 팀"
              action={
                <Link
                  href={`${basePath}/teams`}
                  style={{ fontSize: mobileFontSize(13), color: c.gray500 }}
                >
                  더보기 →
                </Link>
              }
            />
            <TeamGrid style={{ marginTop: 16 }}>
              {teams.slice(0, 6).map((team) => (
                <TeamCard key={team.id} team={toTeamCard(team)} />
              ))}
            </TeamGrid>
          </section>
        )}
        {/* Figma 503:2017 — 홈과 같은 contestCard/normal(298×416) 4장. */}
        <section style={{ marginTop: 28 }}>
          <SectionHeader
            title="이 챌린지와 유사한 챌린지"
            action={
              <Link href="/explore" style={{ fontSize: mobileFontSize(13), color: c.gray500 }}>
                더보기 →
              </Link>
            }
          />
          {similarQuery.isPending ? null : similarContests.length ? (
            <>
              <DesktopOnly>
                <Related>
                  {similarContests.slice(0, 4).map((x) => (
                    <ContestCard
                      key={x.id}
                      contest={x}
                      href={contestHref(x.id, x.publicNo)}
                      variant="poster"
                    />
                  ))}
                </Related>
              </DesktopOnly>
              <MobileOnly>
                <Related>
                  {similarContests.slice(0, 2).map((x) => (
                    <ContestCard
                      key={x.id}
                      contest={x}
                      href={contestHref(x.id, x.publicNo)}
                      simple
                    />
                  ))}
                </Related>
              </MobileOnly>
            </>
          ) : (
            <Muted>아직 추천할 유사 챌린지가 없어요.</Muted>
          )}
        </section>
      </DetailContent>
      {posterZoomOpen &&
        posterUrl &&
        createPortal(
          <ZoomBackdrop
            role="presentation"
            onMouseDown={(event) => {
              if (event.currentTarget === event.target) closePosterZoom();
            }}
          >
            <ZoomDialog role="dialog" aria-modal="true" aria-label="포스터 확대 보기">
              <ZoomCloseButton
                ref={zoomCloseRef}
                type="button"
                aria-label="포스터 확대 닫기"
                autoFocus
                onClick={closePosterZoom}
              >
                ×
              </ZoomCloseButton>
              {/* eslint-disable-next-line @next/next/no-img-element -- 업로드·외부 URL(호스트가 환경별로 다름)이라 next/image 최적화 대상이 아니다. */}
              <img src={posterUrl} alt={`${detail.title} 포스터 확대`} />
            </ZoomDialog>
          </ZoomBackdrop>,
          document.body,
        )}
    </UserShell>
  );
}
// Figma Content는 상단 여백 20px(기본 Content는 40px).
const DetailContent = styled(Content)({
  paddingTop: 20,
  [mobile]: { paddingTop: 24 },
});
// 흰 배경 헤더 — 포스터를 자르지 않고 원본 비율 전체로 보여 주고, 오른쪽에 제목·정보·버튼을 둔다.
const Intro = styled.div({
  marginBottom: 28,
  '.intro-inner': {
    display: 'flex',
    alignItems: 'stretch',
    gap: 24,
  },
  '.cover': {
    width: 315.732,
    minHeight: 221.013,
    borderRadius: 18.944,
    background: c.gray100,
    display: 'grid',
    placeItems: 'center',
    flexShrink: 0,
    alignSelf: 'flex-start',
    overflow: 'hidden',
    '.cover-zoom': {
      display: 'block',
      width: '100%',
      padding: 0,
      border: 0,
      background: 'transparent',
      cursor: 'zoom-in',
    },
    img: { width: '100%', height: 'auto', display: 'block' },
    span: { fontSize: mobileFontSize(56), fontWeight: 700, color: c.white },
  },
  '.intro-body': {
    flex: 1,
    minWidth: 0,
    minHeight: 221.013,
    display: 'flex',
    flexDirection: 'column',
    // 제목·기관은 포스터 상단에, 정보·버튼은 포스터 하단에 맞춘다.
    justifyContent: 'space-between',
    gap: 16,
  },
  // Figma 1744:8902 — 제목 블록과 오른쪽 위 세로 점(⋮) 메뉴를 양 끝에 둔다.
  '.heading-row': {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    minWidth: 0,
  },
  '.heading': { display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0, flex: 1 },
  '.org': { ...textStyle.body, color: c.gray700 },
  '.meta': { display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 },
  '.facts': {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    minHeight: 44,
    margin: 0,
    '& > div': { display: 'flex', alignItems: 'flex-start', gap: 9, minWidth: 0 },
    dt: { ...textStyle.bodySmall, fontWeight: 600, color: c.gray900, flexShrink: 0 },
    dd: {
      ...textStyle.bodySmall,
      margin: 0,
      color: c.gray700,
      minWidth: 0,
      overflowWrap: 'anywhere',
    },
  },
  '.actions': { display: 'flex', alignItems: 'stretch', gap: 8 },
  [mobile]: {
    marginBottom: 24,
    '.intro-inner': {
      flexDirection: 'column',
      gap: 24,
    },
    '.cover': {
      width: 'calc(100% + 32px)',
      minHeight: 0,
      margin: '-24px -16px 0',
      borderRadius: 0,
      span: { fontSize: mobileFontSize(44), padding: '48px 0' },
    },
    '.intro-body': { minHeight: 0, gap: 12 },
    '.facts': { display: 'none' },
  },
});
// Figma 195:1153 — 22px Bold, 한 줄(넘치면 말줄임).
const IntroTitle = styled.h1({
  margin: 0,
  fontSize: mobileFontSize(22),
  fontWeight: 700,
  lineHeight: 'normal',
  color: c.gray900,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
// Figma headerBtns — 캘린더(파랑)·북마크·공유: 12px, 패딩 6/12, 라운드 8, 아이콘 14 + 간격 6.
const HeaderButton = styled.button({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  boxSizing: 'border-box',
  height: 26,
  padding: '0 12px',
  borderRadius: 8,
  border: `0.5px solid ${c.gray100}`,
  background: c.white,
  ...textStyle.metaText,
  color: c.gray700,
  whiteSpace: 'nowrap',
  cursor: 'pointer',
  transition: 'background 0.15s ease',
  '&:hover:not(:disabled)': { background: c.gray50 },
  '&:disabled': { cursor: 'default', opacity: 0.6 },
  '&.primary': {
    border: 0,
    background: c.primary,
    color: c.gray50,
    fontWeight: 600,
    '&:hover:not(:disabled)': { background: c.primaryHover },
  },
  '.calendar-icon': {
    position: 'relative',
    width: 14,
    height: 14,
    overflow: 'hidden',
    flexShrink: 0,
    img: {
      position: 'absolute',
      left: '-18.03%',
      top: '-19.62%',
      width: '140%',
      height: '140%',
      maxWidth: 'none',
    },
  },
});
const DetailStat = styled.span({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 2,
  color: c.gray500,
  ...textStyle.metaText,
  whiteSpace: 'nowrap',
});
const Columns = styled.div({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) 320px',
  alignItems: 'start',
  gap: 24,
  [mobile]: { display: 'flex', flexDirection: 'column' },
});
// Figma 195:1172 LeftMain — 탭·본문 이미지·정보·CTA 사이 간격 20.
const LeftMain = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 20,
  minWidth: 0,
  width: '100%',
});
const Sidebar = styled(DesktopOnly)({
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  minWidth: 0,
  position: 'sticky',
  top: 24,
});
// 포스터를 원래 비율 그대로 보여 줘 프레임에 회색 여백이 남지 않게 한다.
const PosterFrame = styled.button({
  display: 'block',
  width: '100%',
  padding: 0,
  border: 0,
  background: 'transparent',
  borderRadius: 19,
  overflow: 'hidden',
  cursor: 'zoom-in',
  img: { display: 'block', width: '100%', height: 'auto' },
});
const ZoomBackdrop = styled.div({
  position: 'fixed',
  inset: 0,
  zIndex: 1000,
  display: 'grid',
  placeItems: 'center',
  padding: 24,
  background: 'rgb(0 0 0 / 78%)',
});
const ZoomDialog = styled.div({
  position: 'relative',
  maxWidth: 'min(920px, 100%)',
  maxHeight: 'calc(100vh - 48px)',
  overflow: 'auto',
  borderRadius: 12,
  background: c.white,
  img: {
    display: 'block',
    width: '100%',
    height: 'auto',
    maxHeight: 'calc(100vh - 48px)',
    objectFit: 'contain',
  },
});
const ZoomCloseButton = styled.button({
  position: 'absolute',
  top: 10,
  right: 10,
  zIndex: 1,
  display: 'grid',
  placeItems: 'center',
  width: 36,
  height: 36,
  padding: 0,
  border: 0,
  borderRadius: '50%',
  background: 'rgb(0 0 0 / 60%)',
  color: c.white,
  fontSize: mobileFontSize(24),
  lineHeight: 1,
  cursor: 'pointer',
});
// Figma 195:1173 — 활성 탭은 14px SemiBold + 2px 밑줄, 비활성 탭은 15px Regular gray500.
const Tabs = styled.nav({
  display: 'flex',
  borderBottom: `0.5px solid ${c.gray100}`,
  '& a': { padding: '10px 20px', ...textStyle.body, color: c.gray500 },
  '& a[aria-current=page]': {
    ...textStyle.h3,
    color: c.primary,
    boxShadow: `inset 0 -2px 0 ${c.primary}`,
  },
});
const DescriptionBody = styled.div({
  ...textStyle.body,
  color: c.gray900,
  '& img': { display: 'block', maxWidth: '100%', height: 'auto' },
});
// Figma 484:3716 — 섹션 간격 40, 제목 15 SemiBold gray900 / 본문 15 Regular gray700(간격 8).
const InfoSections = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 40,
  '& section': { display: 'flex', flexDirection: 'column', gap: 8 },
  '& h2': { margin: 0, ...textStyle.bodyStrong, color: c.gray900 },
});
const SectionBody = styled.div({
  ...textStyle.body,
  color: c.gray700,
  whiteSpace: 'pre-line',
  overflowWrap: 'anywhere',
});
const Attachments = styled.ul({
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  margin: 0,
  padding: 0,
  listStyle: 'none',
  button: { textDecoration: 'underline', color: c.primary, ...textStyle.body },
});
// Figma ctaBtn 195:1193(높이 46) / teamCta 195:1190(높이 45, 1px 테두리, 14px).
const ApplyButton = styled(Button)({ minHeight: 46, ...textStyle.bodyStrong });
const TeamCtaButton = styled(Button)({
  minHeight: 45,
  border: `1px solid ${c.primary}`,
  ...textStyle.buttonLabel,
});
// Figma 195:1195 sideCard — 0.5px gray100 테두리, 패딩 16, 행 간격 12, 13px 라벨/값.
const Summary = styled.div({
  border: `0.5px solid ${c.gray100}`,
  borderRadius: 12,
  padding: 16,
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
  b: { ...textStyle.h3, color: c.gray900 },
  '& dl': { display: 'flex', flexDirection: 'column', gap: 12, margin: 0 },
  '& dl > div': { display: 'flex', justifyContent: 'space-between', gap: 12 },
  '& dt': { ...textStyle.caption, color: c.gray500, flexShrink: 0 },
  '& dd': { ...textStyle.subtitle, margin: 0, color: c.gray900, textAlign: 'right', minWidth: 0 },
});
const SummaryTags = styled.div({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'flex-end',
  gap: 6,
});
const SummaryLink = styled.a({
  color: c.primary,
  textDecoration: 'underline',
  textUnderlineOffset: 3,
  overflowWrap: 'anywhere',
});
const SummaryTag = styled.span({
  display: 'inline-flex',
  padding: '3px 8px',
  borderRadius: 4,
  background: c.gray100,
  color: c.gray700,
  ...textStyle.finePrint,
});
// 주최(organizer) — 기업 프로필로 가는 링크. Figma 15px gray700, 호버에는 밑줄만 표시한다.
const OrgLink = styled(Link)({
  ...textStyle.body,
  color: c.gray700,
  textDecoration: 'none',
  '&:hover': { textDecoration: 'underline' },
});
const Related = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(4,minmax(0,1fr))',
  gap: 16,
  marginTop: 16,
  [mobile]: {
    gridTemplateColumns: 'repeat(2,minmax(0,1fr))',
    '& > article:nth-of-type(n+3)': { display: 'none' },
  },
});
