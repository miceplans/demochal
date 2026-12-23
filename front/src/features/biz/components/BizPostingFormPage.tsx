'use client';

import { useParams, useRouter } from 'next/navigation';
import styled from '@emotion/styled';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { generated } from '@semochal/api-client';
import { Button } from '@/components/common/Primitives';
import { BizContent, useBizHref } from '@/components/biz/BizShell';
import { LOCAL_ERROR_TOAST_META, useToast } from '@/components/common/Toast';
import { adError } from '@/lib/api-error';
import { normalizeTopic } from '@/lib/topics';
import { colors as c } from '@/styles/design';
import { EMPTY_POSTING, toDateInput, toDateTimeInput } from './BizPostingFormPage.logic';
import { PostingForm } from './PostingForm';

export { normalizeFontTags } from './BizPostingFormPage.logic';

// 저장 직후 공고 관리로 돌아가도 캐시에 남은 이전 값(모집방법 등)이 보이지 않게 목록을 다시 받게 한다.
async function invalidateMyChallenges(queryClient: QueryClient) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: generated.getListMyChallengesQueryKey() }),
    queryClient.invalidateQueries({ queryKey: generated.getListMyChallengesInfiniteQueryKey() }),
  ]);
}

export function BizPostingFormPage() {
  const router = useRouter();
  const hrefOf = useBizHref();
  const businessQuery = generated.useFindMyBusiness({ query: { meta: LOCAL_ERROR_TOAST_META } });
  const businessId = businessQuery.data?.status === 200 ? (businessQuery.data.data.id ?? '') : '';
  const loading = businessQuery.isPending;
  const loadError = businessQuery.isError ? adError(businessQuery.error) : '';

  const createChallenge = generated.useCreateChallenge();
  const queryClient = useQueryClient();

  return (
    <PostingForm
      initial={EMPTY_POSTING}
      draftKey="posting:new"
      submitLabel="게시하기"
      submittingLabel="게시 중…"
      disabled={loading || !businessId}
      initialError={loadError}
      onSubmit={async (values) => {
        // 생성 스펙은 null을 받지 않으므로(nullable이 아닌 선택 필드), 수정용 폼 값의 null은 생략으로 바꿔 본다.
        const response = await createChallenge.mutateAsync({
          data: {
            businessId,
            ...values,
            category: values.category ?? undefined,
            eventStartDate: values.eventStartDate ?? undefined,
            eventEndDate: values.eventEndDate ?? undefined,
            supervisor: values.supervisor ?? undefined,
            sponsor: values.sponsor ?? undefined,
            supporter: values.supporter ?? undefined,
            targetOther: values.targetOther ?? undefined,
            targets: values.targets ?? undefined,
            organizerType: values.organizerType ?? undefined,
            prizeAmount: values.prizeAmount ?? undefined,
            feeBankName: values.feeBankName ?? undefined,
            feeAccountNumber: values.feeAccountNumber ?? undefined,
            feeAccountHolder: values.feeAccountHolder ?? undefined,
            feePaymentUrl: values.feePaymentUrl ?? undefined,
            posterFileId: values.posterFileId ?? undefined,
            thumbnailFileId: values.thumbnailFileId ?? undefined,
            summary: values.summary ?? undefined,
            hashtags: values.hashtags ?? undefined,
            topics: values.topics ?? undefined,
            inquiryContact: values.inquiryContact ?? undefined,
            homepageUrl: values.homepageUrl ?? undefined,
            visibility: values.visibility,
          },
        });
        await invalidateMyChallenges(queryClient);
        router.push(hrefOf(`/postings/${response.data.id}`));
      }}
    />
  );
}

export function BizPostingEditPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const hrefOf = useBizHref();
  const toast = useToast();
  const queryClient = useQueryClient();
  const challengeQuery = generated.useGetMyChallenge(id, { query: { enabled: Boolean(id) } });
  const updateChallenge = generated.useUpdateChallenge();
  const challenge = challengeQuery.data?.status === 200 ? challengeQuery.data.data : undefined;

  if (challengeQuery.isPending)
    return (
      <BizContent>
        <Message>공고 정보를 불러오는 중입니다.</Message>
      </BizContent>
    );
  if (!challenge)
    return (
      <BizContent>
        <Message>
          공고를 불러오지 못했습니다.{' '}
          <Button tone="plain" small type="button" onClick={() => void challengeQuery.refetch()}>
            다시 시도
          </Button>
        </Message>
      </BizContent>
    );

  return (
    <PostingForm
      initial={{
        title: challenge.title ?? '',
        description: challenge.description ?? '',
        price: challenge.price ?? 0,
        feePaymentMethod: challenge.feePaymentMethod,
        feeBankName: challenge.feeBankName ?? '',
        feeAccountNumber: challenge.feeAccountNumber ?? '',
        feeAccountHolder: challenge.feeAccountHolder ?? '',
        feePaymentUrl: challenge.feePaymentUrl ?? '',
        startDate: toDateTimeInput(challenge.startDate),
        endDate: toDateTimeInput(challenge.endDate),
        eventStartDate: toDateInput(challenge.eventStartDate ?? undefined),
        eventEndDate: toDateInput(challenge.eventEndDate ?? undefined),
        host: challenge.host ?? '',
        supervisor: challenge.supervisor ?? '',
        sponsor: challenge.sponsor ?? '',
        supporter: challenge.supporter ?? '',
        targetOther: challenge.targetOther ?? '',
        attachments: challenge.attachments ?? [],
        category: challenge.category ?? '',
        posterUrl: challenge.posterUrl ?? null,
        targets: challenge.targets ?? [],
        organizerType: challenge.organizerType ?? null,
        prizeAmount:
          challenge.prizeAmount === undefined || challenge.prizeAmount === null
            ? ''
            : String(challenge.prizeAmount),
        recruitMethod: challenge.recruitMethod,
        recruitUrl: challenge.recruitUrl ?? '',
        summary: challenge.summary ?? '',
        hashtags: (challenge.hashtags ?? []).join(', '),
        topics: (challenge.topics ?? []).map(normalizeTopic),
        inquiryContact: challenge.inquiryContact ?? '',
        homepageUrl: challenge.homepageUrl ?? '',
        visibility: challenge.visibility === 'private' ? 'private' : 'public',
      }}
      draftKey={`posting:edit:${id}`}
      submitLabel="수정 저장"
      submittingLabel="저장 중…"
      onSubmit={async (values) => {
        await updateChallenge.mutateAsync({ id, data: values });
        await queryClient.invalidateQueries({ queryKey: generated.getGetMyChallengeQueryKey(id) });
        await invalidateMyChallenges(queryClient);
        toast.success('공고를 수정했습니다');
        router.push(hrefOf(`/postings/${id}`));
      }}
    />
  );
}

const Message = styled.p({ color: c.gray700, margin: 0 });
