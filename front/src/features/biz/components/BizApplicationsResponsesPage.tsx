'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import styled from '@emotion/styled';
import { useQueryClient } from '@tanstack/react-query';
import { generated } from '@semochal/api-client';
import { Icon } from '@/components/common/Primitives';
import { LoadingState } from '@/components/common/LoadingState';
import { BizContent, useBizHref } from '@/components/biz/BizShell';
import { apiErrorMessage } from '@/lib/api-error';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { ApplicationResponsePanel } from './ApplicationResponsePanel';
import { ApplicationTable, type ApplicationPatch } from './ApplicationTable';
import { applicationStatTitle, findApplicationStat } from './BizApplicationsPage.logic';

/** 신청자 응답 > 상태별 응답 목록 — 모든 행사의 지원서를 상태(전체·제출 완료·검토 중…)별로 모아 보여준다. */
export function BizApplicationsResponsesPage({ statKey }: { statKey: string }) {
  const hrefOf = useBizHref();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const stat = findApplicationStat(statKey);
  const applicationsQuery = generated.useListManagedApplications();
  const rows = useMemo(
    () =>
      stat && applicationsQuery.data?.status === 200
        ? applicationsQuery.data.data.filter(stat.match)
        : [],
    [applicationsQuery.data, stat],
  );
  const selected = rows.find((row) => row.id === selectedId) ?? null;

  const updateApplicationMutation = generated.useUpdateApplication();
  const update = async (applicationId: string, body: ApplicationPatch) => {
    try {
      await updateApplicationMutation.mutateAsync({
        id: applicationId,
        data: body as Parameters<typeof updateApplicationMutation.mutateAsync>[0]['data'],
      });
      await queryClient.invalidateQueries({
        queryKey: generated.getListManagedApplicationsQueryKey(),
      });
    } catch {
      // 전역 MutationCache onError 토스트가 실패를 알린다.
    }
  };

  if (!stat) return null;
  const ready = !applicationsQuery.isPending && !applicationsQuery.isError;

  return (
    <Content>
      <BackLink href={hrefOf('/applications')} aria-label="신청자 응답으로 돌아가기">
        <Icon src="/assets/icons/admin-back.svg" size={24} alt="" />
        신청자 응답
      </BackLink>
      <PageHeading>
        {applicationStatTitle(stat)}
        {ready && ` (${rows.length.toLocaleString()})`}
      </PageHeading>
      {applicationsQuery.isPending && <LoadingState label="신청자 응답을 불러오는 중입니다." />}
      {applicationsQuery.isError && (
        <Message role="alert">
          {apiErrorMessage(applicationsQuery.error, '신청자 응답을 불러오지 못했습니다.')}
        </Message>
      )}
      {ready && (
        <ApplicationTable
          rows={rows}
          challengeTitleOf={(row) => row.challengeTitle ?? '—'}
          onUpdate={(applicationId, patch) => void update(applicationId, patch)}
          onOpen={(applicationId) =>
            setSelectedId((current) => (current === applicationId ? null : applicationId))
          }
          selectedId={selectedId}
        />
      )}
      {selected && (
        <ApplicationResponsePanel application={selected} onClose={() => setSelectedId(null)} />
      )}
    </Content>
  );
}

const Content = styled(BizContent)({ maxWidth: 'none', gap: 24 });
const BackLink = styled(Link)({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  alignSelf: 'flex-start',
  ...textStyle.subtitle,
  color: c.gray900,
  '&:hover': { color: c.primary },
});
const PageHeading = styled.h1({ margin: 0, ...textStyle.display, color: c.gray900 });
const Message = styled.p({ margin: 0, color: c.gray500 });
