'use client';

import { useState, type FormEvent } from 'react';
import styled from '@emotion/styled';
import { useQueryClient } from '@tanstack/react-query';
import { generated } from '@semochal/api-client';
import {
  Field,
  FieldInput,
  OutlineButton,
  PrimaryButton,
  SectionHeader,
  SectionTitle,
} from '@/components/biz/BizShell';
import { useToast } from '@/components/common/Toast';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';

/**
 * 공고 관리 화면의 수상작 등록·삭제. 등록한 수상작은 공개 상세에 노출되고, 관심분야가 맞는
 * 사용자에게 '관심분야 새 수상작' 알림이 챌린지당 1회 간다(서버 워커 스캔).
 */
export function ChallengeAwardsPanel({ challengeId }: { challengeId: string }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const awardsQuery = generated.useListMyChallengeAwards(challengeId);
  const awards = awardsQuery.data?.status === 200 ? awardsQuery.data.data : [];
  const createAward = generated.useCreateChallengeAward();
  const deleteAward = generated.useDeleteChallengeAward();
  const [rank, setRank] = useState('');
  const [winnerName, setWinnerName] = useState('');

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: generated.getListMyChallengeAwardsQueryKey(challengeId),
      }),
      queryClient.invalidateQueries({
        queryKey: generated.getListChallengeAwardsQueryKey(challengeId),
      }),
    ]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!rank.trim() || !winnerName.trim()) return;
    try {
      await createAward.mutateAsync({
        id: challengeId,
        data: { rank: rank.trim(), winnerName: winnerName.trim() },
      });
      setRank('');
      setWinnerName('');
      await refresh();
      toast.success('수상작을 등록했어요');
    } catch {
      // 전역 MutationCache onError 토스트가 실패를 알린다.
    }
  };

  const remove = async (awardId: string) => {
    try {
      await deleteAward.mutateAsync({ id: challengeId, awardId });
      await refresh();
    } catch {
      // 전역 MutationCache onError 토스트가 실패를 알린다.
    }
  };

  return (
    <Panel aria-label="수상작 관리">
      <SectionHeader>
        <SectionTitle>수상작</SectionTitle>
      </SectionHeader>
      <Form onSubmit={submit}>
        <Field>
          시상명
          <FieldInput
            value={rank}
            maxLength={50}
            placeholder="예: 대상"
            onChange={(event) => setRank(event.target.value)}
          />
        </Field>
        <Field>
          수상자·수상팀
          <FieldInput
            value={winnerName}
            maxLength={100}
            placeholder="예: 팀 세모"
            onChange={(event) => setWinnerName(event.target.value)}
          />
        </Field>
        <PrimaryButton
          type="submit"
          disabled={createAward.isPending || !rank.trim() || !winnerName.trim()}
        >
          수상작 등록
        </PrimaryButton>
      </Form>
      {awards.length === 0 ? (
        <Empty>아직 등록한 수상작이 없어요.</Empty>
      ) : (
        <List>
          {awards.map((award) => (
            <Item key={award.id}>
              <span>
                <strong>{award.rank}</strong> {award.winnerName}
              </span>
              <OutlineButton
                type="button"
                disabled={deleteAward.isPending}
                onClick={() => void remove(award.id)}
              >
                삭제
              </OutlineButton>
            </Item>
          ))}
        </List>
      )}
    </Panel>
  );
}

const Panel = styled.section({ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 32 });
const Form = styled.form({
  display: 'grid',
  gridTemplateColumns: '1fr 1fr auto',
  gap: 12,
  alignItems: 'end',
});
const Empty = styled.p({ ...textStyle.body, color: c.gray500, margin: 0 });
const List = styled.ul({
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
});
const Item = styled.li({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 12,
  ...textStyle.body,
  color: c.gray900,
});
