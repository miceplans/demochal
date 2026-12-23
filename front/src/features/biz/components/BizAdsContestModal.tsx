'use client';

import { useState } from 'react';
import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { Modal } from '@/components/common/Feedback';
import { Button } from '@/components/common/Primitives';
import { AdContestList, type AdContest } from '@/components/ads/AdContestList';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import type { BizAdsController } from './useBizAdsController';

const PAGE_SIZE = 40;

// 공모전 카드 광고에 띄울 내 공모전을 고르는 모달. 선택하면 기간·결제 단계로 넘어간다.
export function BizAdsContestModal({ controller }: { controller: BizAdsController }) {
  if (!controller.contestPickerPlacement || typeof document === 'undefined') return null;
  // 열 때마다 새로 마운트해 그 시점의 공고 목록과 이전 선택으로 시작한다.
  return <BizAdsContestPopup controller={controller} />;
}

function BizAdsContestPopup({ controller }: { controller: BizAdsController }) {
  const { adContest, contestPickerPlacement, setContestPickerPlacement, submitContest } =
    controller;
  const [selected, setSelected] = useState<AdContest | null>(adContest);
  const [opening, setOpening] = useState(false);
  const [now] = useState(() => Date.now());
  const query = generated.useListMyChallengesInfinite(
    { limit: PAGE_SIZE },
    {
      query: {
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (last) =>
          last.status === 200 ? (last.data.nextCursor ?? undefined) : undefined,
      },
    },
  );
  // 서버(AdsService.advertisableChallenge)와 같은 조건: 게시·공개 중이고 접수가 끝나지 않은 공모전.
  const contests = (query.data?.pages ?? [])
    .flatMap((page) => (page.status === 200 ? page.data.items : []))
    .filter(
      (item) =>
        item.status === 'published' &&
        item.visibility !== 'private' &&
        new Date(item.endDate).getTime() > now,
    );
  const close = () => setContestPickerPlacement(null);
  const submit = async () => {
    if (!selected || opening) return;
    setOpening(true);
    await submitContest(selected);
    setOpening(false);
  };

  return (
    <Modal open title="광고할 공모전" onClose={close} width={720}>
      <Description>
        {contestPickerPlacement === 'explore'
          ? '전체 챌린지 첫 줄 맨 오른쪽에 보여줄 공모전을 골라주세요.'
          : '홈 AI 추천 목록 맨 앞에 보여줄 공모전을 골라주세요.'}
      </Description>
      <AdContestList
        contests={contests}
        value={selected?.id ?? ''}
        onChange={setSelected}
        message={
          query.isPending
            ? '공모전을 불러오는 중이에요.'
            : query.isError
              ? '공모전을 불러오지 못했어요. 잠시 후 다시 시도해주세요.'
              : '접수 중인 공개 공모전이 없어요.'
        }
      />
      {query.hasNextPage && (
        <Button
          tone="plain"
          type="button"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? '불러오는 중…' : '공모전 더 불러오기'}
        </Button>
      )}
      <Actions>
        <Button tone="plain" type="button" onClick={close}>
          취소
        </Button>
        <Button type="button" disabled={!selected || opening} onClick={() => void submit()}>
          기간 선택하기
        </Button>
      </Actions>
    </Modal>
  );
}

const Description = styled.p({ margin: 0, ...textStyle.caption, color: c.gray500 });
const Actions = styled.div({ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 15 });
