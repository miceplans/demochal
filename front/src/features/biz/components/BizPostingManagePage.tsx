'use client';

import { useParams } from 'next/navigation';
import { LoadingState } from '@/components/common/LoadingState';
import { useQueryClient } from '@tanstack/react-query';
import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { BizContent, BizLink } from '@/components/biz/BizShell';
import { colors as c, mobile, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { BIZ_RADIUS } from '@/components/biz/BizUi';
import { contestFacts } from '@/components/contests/contestFacts';
import { siteHref } from '@/lib/biz';
import { PostingStats } from './PostingStats';
import { ApplicationTable, type ApplicationPatch } from './ApplicationTable';

export function BizPostingManagePage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const challengeQuery = generated.useGetMyChallenge(id ?? '', { query: { enabled: !!id } });
  const challenge = challengeQuery.data?.status === 200 ? challengeQuery.data.data : undefined;
  const applicationsParams = { challengeId: id ?? '' };
  const applicationsQuery = generated.useListManagedApplications(applicationsParams, {
    query: { enabled: !!id },
  });
  const applications = applicationsQuery.data?.status === 200 ? applicationsQuery.data.data : [];
  type ManagedApplication = (typeof applications)[number];
  const updateApplicationMutation = generated.useUpdateApplication();

  const loading = challengeQuery.isPending || applicationsQuery.isPending;
  const loadError =
    challengeQuery.isError || applicationsQuery.isError ? '공고 정보를 불러오지 못했습니다.' : '';
  const retry = () => {
    void challengeQuery.refetch();
    void applicationsQuery.refetch();
  };

  async function updateApplication(application: ManagedApplication, patch: ApplicationPatch) {
    if (!application.id) return;
    try {
      await updateApplicationMutation.mutateAsync({
        id: application.id,
        data: patch as Parameters<typeof updateApplicationMutation.mutateAsync>[0]['data'],
      });
      await queryClient.invalidateQueries({
        queryKey: generated.getListManagedApplicationsQueryKey(applicationsParams),
      });
    } catch {
      // 전역 MutationCache onError 토스트가 실패를 알린다.
    }
  }

  if (loading)
    return (
      <BizContent>
        <LoadingState label="공고 정보를 불러오는 중입니다." />
      </BizContent>
    );
  if (loadError && !challenge)
    return (
      <BizContent>
        <Message>
          {loadError}
          <button type="button" onClick={retry}>
            다시 시도
          </button>
        </Message>
      </BizContent>
    );
  if (!challenge)
    return (
      <BizContent>
        <Message>공고를 찾을 수 없습니다.</Message>
      </BizContent>
    );

  const facts = contestFacts(challenge);
  const poster = challenge.posterUrl ?? challenge.thumbnailUrl;

  return (
    <BizContent>
      <section aria-label="공고 정보">
        <HeaderRow>
          <Thumb aria-hidden>
            {poster ? <Cover src={poster} alt="" /> : <span>{facts.title.slice(0, 1)}</span>}
          </Thumb>
          <HeaderInfo>
            <div style={{ display: 'grid', gap: 10 }}>
              <PostingTitle>{facts.title}</PostingTitle>
              <PostingOrg>{facts.org}</PostingOrg>
            </div>
            <Facts>
              {facts.factRows.map(({ label, value, href }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>
                    {href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer">
                        {value}
                      </a>
                    ) : (
                      value
                    )}
                  </dd>
                </div>
              ))}
            </Facts>
            <ActionRow>
              <EditLink href={`/postings/${challenge.id}/edit`}>챌린지 편집하기</EditLink>
              <EditLink href={`/postings/${challenge.id}/form`}>신청폼 만들기</EditLink>
              <ViewLink href={siteHref(`/contests/${challenge.publicNo ?? challenge.id}`)}>
                자세히 보기
              </ViewLink>
            </ActionRow>
          </HeaderInfo>
        </HeaderRow>
      </section>
      <PostingStats id={challenge.id ?? id} />
      {loadError && <Error role="alert">{loadError}</Error>}
      <ApplicationTable
        rows={applications}
        onUpdate={(applicationId, patch) => {
          const target = applications.find((row) => row.id === applicationId);
          if (target) void updateApplication(target, patch);
        }}
      />
    </BizContent>
  );
}

const HeaderRow = styled.div({
  [mobile]: { flexDirection: 'column' },
  display: 'flex',
  gap: 24,
  alignItems: 'stretch',
  width: '100%',
});
const Cover = styled.img({ display: 'block', width: '100%', height: 'auto' });
const Thumb = styled.div({
  width: 'min(40%,316px)',
  minHeight: 221,
  display: 'grid',
  placeItems: 'center',
  alignSelf: 'flex-start',
  overflow: 'hidden',
  borderRadius: BIZ_RADIUS,
  background: c.gray100,
  fontSize: mobileFontSize(56),
  fontWeight: 700,
  color: c.white,
  [mobile]: { width: '100%', minHeight: 160 },
});
const HeaderInfo = styled.div({
  flex: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  overflowWrap: 'anywhere',
});
const PostingTitle = styled.h1({ margin: 0, fontSize: mobileFontSize(22), color: c.gray900 });
const PostingOrg = styled.span({ ...textStyle.body, color: c.gray700 });
const Facts = styled.dl({
  display: 'grid',
  gap: 8,
  margin: 'auto 0 0',
  ...textStyle.bodySmall,
  '>div': { display: 'flex', alignItems: 'flex-start', gap: 9, minWidth: 0 },
  dt: { fontWeight: 600, color: c.gray900, flexShrink: 0 },
  dd: { margin: 0, color: c.gray700, minWidth: 0 },
  a: { color: c.primary, textDecoration: 'underline' },
});
const ActionRow = styled.div({ display: 'flex', gap: 9, width: '100%' });
const EditLink = styled(BizLink)({
  flex: 1,
  height: 37,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 6,
  background: c.white,
  color: c.gray900,
  ...textStyle.overline,
});
const ViewLink = styled.a({
  flex: 1,
  height: 37,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  border: 0,
  borderRadius: 6,
  background: c.primary,
  color: c.white,
  ...textStyle.subtitle,
});

const Message = styled.div({
  padding: 40,
  textAlign: 'center',
  color: c.gray700,
  '& button': {
    marginLeft: 12,
    color: c.primary,
    textDecoration: 'underline',
    background: 'none',
    border: 0,
  },
});
const Error = styled.p({ color: c.red, marginBottom: 16 });
