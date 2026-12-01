'use client';
import { RichDescription } from '@/components/common/RichDescription';
import { isRichHtml } from '@/lib/rich-text';
import { Fragment, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import styled from '@emotion/styled';
import { UserShell, Content } from '@/components/common/UserShell';
import {
  Button,
  DesktopOnly,
  MobileOnly,
  Row,
  Stack,
  Muted,
  Title,
  Tag,
  EyeIcon,
  formatCount,
  HeartIcon,
  Icon,
  IconButton,
  SectionHeader,
} from '@/components/common/Primitives';
import { colors as c, mobile } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { ShareMenu } from '@/components/common/ShareMenu';
import { useToast } from '@/components/common/Toast';
import { isBookmarkableId, useBookmarks } from '@/features/bookmarks/useBookmarks';
import { ContestCard } from './ContestCard';
import { ChallengeInterestStats } from './ChallengeInterestStats';
import { TeamGrid, TeamCard } from '@/components/teams/TeamCard';
import { toTeamCard } from '@/components/teams/team-model';
import { useQueryClient } from '@tanstack/react-query';
import { generated } from '@semochal/api-client';
import type { Contest } from '@/data/user-design';
import { desktopContests, contests, contestDetail } from '@/data/user-design';
import { daysUntil, isPastDeadline } from '@/lib/date';
import { challengeEligibility } from '@/lib/challenge';
import { splitCategories } from '@/lib/categories';
import {
  formatDate,
  formatDateTime,
  POSTER_ASPECT,
  splitPlainItems,
} from './ContestDetailPage.logic';

// challengeId가 있으면 GET /challenges/{id} 기준의 실제 상세, 없으면 /contests/public-data 데모 상세.
export function ContestDetailPage({
  teamTab = false,
  challengeId,
}: {
  teamTab?: boolean;
  challengeId?: string;
}) {
  // 실제 챌린지 상세만 서버 북마크 대상이다. 데모 상세(/contests/public-data)는 UUID가 없어 비활성.
  const bookmarkId = challengeId;
  const { bookmarks, toggleBookmark, isToggling } = useBookmarks();
  const saved = bookmarks.some((item) => item.id === bookmarkId);
  const [applyVisible, setApplyVisible] = useState(true);
  // 상단 Intro가 화면에서 사라졌는지 — 사이드바 포스터 표시 여부를 결정한다.
  const [introInView, setIntroInView] = useState(true);
  // D-day 계산 기준 시각은 마운트 시 한 번만 잡는다(렌더 중 Date.now() 호출 금지).
  const [now] = useState(() => Date.now());
  const challengeQuery = generated.useGetChallenge(challengeId ?? '', {
    query: { enabled: Boolean(challengeId) },
  });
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
    if (!challengeId || recordedViewId.current === challengeId) return;
    recordedViewId.current = challengeId;
    recordViewMutate({ id: challengeId });
  }, [challengeId, recordViewMutate]);
  // 상세 포스터는 사용자가 크롭한 썸네일을 우선 쓴다 — 원본은 썸네일이 없는 레거시 공고의 폰백이다.
  const posterUrl = challenge?.thumbnailUrl ?? challenge?.posterUrl ?? null;
  // 데모 상세(challengeId 없음)는 데모 포스터, 실제 챌린지는 서버 포스터(없으면 플레이스홀더).
  const sidebarPoster = challengeId ? posterUrl : contestDetail.poster;
  // 정보 탭 하단 팀 섹션과 팀모집 탭이 같은 쿼리를 공유한다.
  // 데모 상세(challengeId 없음)는 전체 모집글을 보여준다.
  const { data: teamList } = generated.useListTeams(challengeId ? { challengeId } : undefined);
  const teams = teamList?.data ?? [];
  // 유사 챌린지 추천 — 실제 챌린지(id 있음)일 때만 조회한다.
  const similarQuery = generated.useListSimilarChallenges(challengeId ?? '', {
    query: { enabled: Boolean(challengeId) },
  });
  const similar = similarQuery.data?.status === 200 ? similarQuery.data.data : [];
  const similarContests: Contest[] = similar
    .filter((item) => Boolean(item.id))
    .map((item) => ({
      id: item.id ?? '',
      title: item.title ?? '',
      category: item.category ?? '',
      days: daysUntil(item.endDate, now),
      closed: isPastDeadline(item.endDate, now),
      posterUrl: item.posterUrl ?? null,
      thumbnailUrl: item.thumbnailUrl ?? null,
      viewCount: item.viewCount,
      likeCount: item.bookmarkCount,
    }));
  const basePath = challengeId ? `/contests/${challengeId}` : '/contests/public-data';
  const external = challenge?.recruitMethod === 'external' && challenge.recruitUrl;
  // 자동 마감 배치 전에도 endDate가 지난 공고는 마감으로 취급한다. 상태가 먼저 closed로
  // 전환된 경우도 함께 막아 CTA와 서버의 공개 목록 기준을 일치시킨다.
  const isClosed = Boolean(
    challenge && (challenge.status === 'closed' || isPastDeadline(challenge.endDate, now)),
  );
  // 신청 API는 ?challenge=<uuid>가 있어야 실제 신청·결제 흐름으로 동작한다(ApplicationPage).
  const applyHref = challengeId
    ? `/applications/new?challenge=${encodeURIComponent(challengeId)}`
    : '/applications/new';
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
        dday: challenge.endDate ? `D-${daysUntil(challenge.endDate, now)}` : '',
        deadline: formatDate(challenge.endDate) || '-',
        sections: [
          ...(challenge.summary ? [{ title: '소개', body: challenge.summary, rich: false }] : []),
          ...((challenge.hashtags ?? []).length
            ? [
                {
                  title: '해시태그',
                  body: (challenge.hashtags ?? []).join(' '),
                },
              ]
            : []),
          ...(challenge.description
            ? [
                {
                  title: '상세 안내',
                  body: challenge.description,
                  rich: true as boolean,
                },
              ]
            : []),
          ...(challenge.inquiryContact
            ? [{ title: '문의 연락처', body: challenge.inquiryContact }]
            : []),
        ],
      }
    : // TODO: 데모 상세(/contests/public-data) 폴백으로 쓰는 user-design.ts contestDetail 목업이다.
      // 이 데모 라우트를 실제 챌린지 id 기반으로 바꾸거나 없앨 때 함께 제거한다(#278).
      contestDetail;
  // 상단 요약 — 실제 챌린지는 가짜 상금 대신 서버 값(참가비·분야·정원)만 쓴다.
  const summaryRows: [string, string][] = challenge
    ? [
        ['마감일', detail.deadline],
        [
          '참가비',
          challenge.price === undefined
            ? '-'
            : challenge.price > 0
              ? `${challenge.price.toLocaleString('ko-KR')}원`
              : '무료',
        ],
        ['분야', challenge.category ?? '-'],
        ['주제', (challenge.topics ?? []).join(', ') || '-'],
        ...(eventPeriod ? [['행사 기간', eventPeriod] as [string, string]] : []),
        ...(challenge.supervisor ? [['주관', challenge.supervisor] as [string, string]] : []),
        ...(challenge.sponsor ? [['협찬', challenge.sponsor] as [string, string]] : []),
        ...(challenge.supporter ? [['후원', challenge.supporter] as [string, string]] : []),
      ]
    : [
        ['마감일', contestDetail.deadline],
        ['총 상금', contestDetail.prizeTotal],
        ['팀 구성', contestDetail.teamSize],
      ];
  const toast = useToast();
  // 첨부파일은 private 버킷이라 5분짜리 presigned URL을 받아 연다.
  const downloadAttachment = async (fileId: string) => {
    if (!challengeId) return;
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
  const ready = !challengeId || Boolean(challenge);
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
  const disabledCtaStyle = { background: c.gray300, borderColor: c.gray300, color: c.white };
  const teamCta = isClosed ? (
    <Button tone="outline" fullWidth disabled style={disabledCtaStyle}>
      이 챌린지 팀 구하기
    </Button>
  ) : (
    <Link
      href={
        challengeId ? `/teams/new?challengeId=${encodeURIComponent(challengeId)}` : '/teams/new'
      }
    >
      <Button as="span" tone="outline" fullWidth>
        이 챌린지 팀 구하기
      </Button>
    </Link>
  );
  const summaryBox = (
    <Summary>
      <b>대회 요약</b>
      <dl>
        {summaryRows.map(([label, value]) => {
          const categoryLabels = label === '분야' ? splitCategories(value) : [];
          return (
            <Fragment key={label}>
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
                ) : (
                  value
                )}
              </dd>
            </Fragment>
          );
        })}
      </dl>
    </Summary>
  );
  if (challengeId && !challenge) {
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
      <Content>
        <Intro ref={introRef}>
          <div className="cover" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element -- 업로드·외부 URL(호스트가 환경별로 다름)이라 next/image 최적화 대상이 아니다. */}
            {posterUrl ? <img src={posterUrl} alt="" /> : <span>{detail.title.slice(0, 1)}</span>}
          </div>
          <div className="intro-body">
            <Title>{detail.title}</Title>
            {/* 주최가 등록 기업이면 그 기업의 공개 프로필로 연결한다(데모 상세는 businessId가 없음). */}
            {challenge?.businessId ? (
              <OrgLink href={`/businesses/${challenge.businessId}`}>{detail.org}</OrgLink>
            ) : (
              <Muted>{detail.org}</Muted>
            )}
            <div className="facts">
              자격 / 대상　{detail.eligibility}
              <br />
              접수기간　{detail.period}
              {eventPeriod && (
                <>
                  <br />
                  행사기간　{eventPeriod}
                </>
              )}
            </div>
            <Row>
              <Tag tone="blue">{detail.dday}</Tag>
              {challenge?.viewCount !== undefined && (
                <DetailStat aria-label={`조회수 ${challenge.viewCount}회`}>
                  <EyeIcon size={18} />
                  <span aria-hidden="true">{formatCount(challenge.viewCount)}</span>
                </DetailStat>
              )}
              <IconButton
                aria-label="북마크"
                aria-pressed={saved}
                disabled={!isBookmarkableId(bookmarkId) || isToggling}
                title={bookmarkId ? undefined : '데모 챌린지는 북마크할 수 없어요'}
                onClick={() => toggleBookmark(bookmarkId)}
              >
                <HeartIcon filled={saved} size={18} />
              </IconButton>
              {challenge?.bookmarkCount !== undefined && (
                <DetailStat aria-label={`하트 ${challenge.bookmarkCount}개`}>
                  {formatCount(challenge.bookmarkCount)}
                </DetailStat>
              )}
              <ShareMenu title={detail.title} />
              <IconLink
                href={
                  challengeId
                    ? `/reports/new?targetType=challenge&targetId=${encodeURIComponent(challengeId)}`
                    : '/reports/new?targetType=challenge'
                }
                aria-label="신고"
              >
                <Icon src="/assets/icons/report.svg" size={18} alt="신고" />
              </IconLink>
            </Row>
          </div>
        </Intro>
        <Columns>
          <div>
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
              <Stack gap={28}>
                <MobileOnly>{summaryBox}</MobileOnly>
                {detail.sections.map((section) => {
                  const { title, body } = section;
                  const rich = 'rich' in section && section.rich;
                  return (
                    <section key={title}>
                      <h2 style={{ fontSize: 15, marginBottom: 10 }}>{title}</h2>
                      {rich ? (
                        <SectionBody>
                          <RichDescription
                            value={isRichHtml(body) ? body : splitPlainItems(body)}
                          />
                        </SectionBody>
                      ) : (
                        <SectionBody style={{ whiteSpace: 'pre-line' }}>{body}</SectionBody>
                      )}
                    </section>
                  );
                })}
                {challenge && (challenge.attachments ?? []).length > 0 && (
                  <section>
                    <h2 style={{ fontSize: 15, marginBottom: 10 }}>첨부파일</h2>
                    <ul
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                        padding: 0,
                      }}
                    >
                      {(challenge.attachments ?? []).map((file) => (
                        <li key={file.fileId} style={{ listStyle: 'none' }}>
                          <button
                            type="button"
                            onClick={() => void downloadAttachment(file.fileId)}
                            style={{
                              textDecoration: 'underline',
                              color: c.primary,
                            }}
                          >
                            {file.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                <div ref={applyRef}>
                  {isClosed ? (
                    <Button fullWidth disabled style={disabledCtaStyle}>
                      참가 신청하기
                    </Button>
                  ) : external ? (
                    <a href={external} target="_blank" rel="noopener noreferrer">
                      <Button as="span" fullWidth>
                        참가 신청하기
                      </Button>
                    </a>
                  ) : (
                    <Link href={applyHref}>
                      <Button as="span" fullWidth>
                        참가 신청하기
                      </Button>
                    </Link>
                  )}
                </div>
                <MobileOnly>{teamCta}</MobileOnly>
              </Stack>
            )}
          </div>
          <Sidebar>
            {!teamTab && !introInView && (
              <PosterFrame>
                {sidebarPoster ? (
                  // eslint-disable-next-line @next/next/no-img-element -- 업로드·외부 URL(호스트가 환경별로 다름)이라 next/image 최적화 대상이 아니다.
                  <img src={sidebarPoster} alt={`${detail.title} 포스터`} />
                ) : (
                  <div role="img" aria-label={`${detail.title} 포스터 없음`} />
                )}
              </PosterFrame>
            )}
            {!teamTab &&
              !applyVisible &&
              (isClosed ? (
                <Button fullWidth disabled style={disabledCtaStyle}>
                  참가 신청하기
                </Button>
              ) : (
                <Link
                  href={external || applyHref}
                  {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                >
                  <Button as="span" fullWidth>
                    참가 신청하기
                  </Button>
                </Link>
              ))}
            {teamCta}
            {summaryBox}
          </Sidebar>
        </Columns>
        {challengeId && !teamTab && <ChallengeInterestStats challengeId={challengeId} />}
        {/* 모집 중인 팀이 없으면(불러오는 중 포함) 섹션 자체를 노출하지 않는다. */}
        {!teamTab && teams.length > 0 && (
          <section style={{ marginTop: 60 }}>
            <SectionHeader
              title="모집 중인 팀"
              action={
                <Link href={`${basePath}/teams`} style={{ fontSize: 13, color: c.gray500 }}>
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
        <section style={{ marginTop: 60 }}>
          <SectionHeader
            title="이 챌린지와 유사한 챌린지"
            action={
              <Link href="/explore" style={{ fontSize: 13, color: c.gray500 }}>
                더보기 →
              </Link>
            }
          />
          {challenge ? (
            similarQuery.isPending ? null : similarContests.length ? (
              <>
                <DesktopOnly>
                  <Related>
                    {similarContests.slice(0, 3).map((x) => (
                      <ContestCard key={x.id} contest={x} href={`/contests/${x.id}`} />
                    ))}
                  </Related>
                </DesktopOnly>
                <MobileOnly>
                  <Related>
                    {similarContests.slice(0, 2).map((x) => (
                      <ContestCard key={x.id} contest={x} href={`/contests/${x.id}`} />
                    ))}
                  </Related>
                </MobileOnly>
              </>
            ) : (
              <Muted>아직 추천할 유사 챌린지가 없어요.</Muted>
            )
          ) : (
            <>
              <DesktopOnly>
                <Related>
                  {desktopContests.slice(0, 3).map((x) => (
                    <ContestCard key={x.id} contest={x} />
                  ))}
                </Related>
              </DesktopOnly>
              <MobileOnly>
                <Related>
                  {contests.slice(4, 6).map((x) => (
                    <ContestCard key={x.id} contest={x} />
                  ))}
                </Related>
              </MobileOnly>
            </>
          )}
        </section>
      </Content>
    </UserShell>
  );
}
const Intro = styled.div({
  display: 'flex',
  gap: 24,
  marginBottom: 60,
  '.cover': {
    width: 315,
    aspectRatio: POSTER_ASPECT,
    borderRadius: 12,
    background: '#d8e4f0',
    display: 'grid',
    placeItems: 'center',
    flexShrink: 0,
    overflow: 'hidden',
    img: { width: '100%', height: '100%', objectFit: 'cover' },
    span: { fontSize: 56, fontWeight: 700, color: 'rgb(255 255 255 / 90%)' },
  },
  '.intro-body': { display: 'flex', flexDirection: 'column', gap: 12, flex: 1 },
  '.facts': {
    marginTop: 'auto',
    ...textStyle.metaText,
    color: c.gray700,
    lineHeight: 1.8,
  },
  [mobile]: {
    flexDirection: 'column',
    gap: 24,
    marginBottom: 24,
    '.cover': {
      width: 'calc(100% + 32px)',
      margin: '-24px -16px 0',
      background: '#d8e4f0',
      borderRadius: 0,
      span: { fontSize: 44 },
    },
    '.facts': { display: 'none' },
    '.intro-body': { gap: 12 },
  },
});
// 상세 본문은 긴 글이라 Muted(13px gray500)보다 크고 진하게 보여준다.
const SectionBody = styled.div({
  ...textStyle.body,
  fontSize: 17,
  color: c.gray900,
  lineHeight: 1.8,
  [mobile]: { fontSize: 15 },
});
const Columns = styled.div({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 860px) minmax(240px, 320px)',
  alignItems: 'start',
  gap: 24,
  [mobile]: { display: 'flex', flexDirection: 'column' },
});
const Sidebar = styled(DesktopOnly)({
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  minWidth: 0,
  position: 'sticky',
  top: 24,
});
const PosterFrame = styled.div({
  width: '100%',
  aspectRatio: POSTER_ASPECT,
  borderRadius: 19,
  background: c.gray100,
  overflow: 'hidden',
  img: {
    display: 'block',
    width: '100%',
    height: '100%',
    objectFit: 'contain',
  },
  div: { width: '100%', height: '100%' },
});
const Tabs = styled.nav({
  display: 'flex',
  gap: 24,
  borderBottom: `0.5px solid ${c.gray100}`,
  marginBottom: 20,
  '& a': { padding: '12px 16px', ...textStyle.bodySmall, color: c.gray500 },
  '& a[aria-current=page]': {
    color: c.primary,
    borderBottom: `0.5px solid ${c.primary}`,
  },
});
const Summary = styled.div({
  background: c.gray50,
  borderRadius: 12,
  padding: 16,
  ...textStyle.caption,
  '& dl': {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 12,
    marginTop: 16,
  },
  '& dt': { color: c.gray500 },
  '& dd': { textAlign: 'right', fontWeight: 600 },
});
const SummaryTags = styled.div({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'flex-end',
  gap: 6,
});
const SummaryTag = styled.span({
  display: 'inline-flex',
  padding: '3px 8px',
  borderRadius: 4,
  background: c.gray200,
  color: c.gray700,
  ...textStyle.finePrint,
});
const IconLink = styled(Link)({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 4,
  borderRadius: 6,
  color: c.gray700,
  transition: 'background 0.15s ease, transform 0.1s ease',
  '&:hover': { background: c.gray50 },
  '&:active': { transform: 'scale(0.85)' },
});
// 주최(organizer) — 기업 프로필로 가는 링크. Muted와 같은 회색을 유지하고 호버에는 밑줄만 표시한다.
// 상세 상단 조회수·하트 수 — 조회수 다음 하트 버튼 옆에 회색 숫자로 붙인다.
const DetailStat = styled.span({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 2,
  color: c.gray500,
  ...textStyle.caption,
  whiteSpace: 'nowrap',
});
const OrgLink = styled(Link)({
  ...textStyle.caption,
  lineHeight: 1.5,
  color: c.gray500,
  textDecoration: 'none',
  '&:hover': { textDecoration: 'underline' },
});
const Related = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(3,minmax(0,1fr))',
  gap: 16,
  marginTop: 16,
  [mobile]: {
    gridTemplateColumns: 'repeat(2,minmax(0,1fr))',
    '& > article:nth-of-type(n+3)': { display: 'none' },
  },
});
