'use client';

import { useId } from 'react';
import styled from '@emotion/styled';
import type { generated } from '@semochal/api-client';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { formatDateDotKst } from '@/lib/date';

type Challenge = NonNullable<
  Awaited<ReturnType<typeof generated.listChallenges>>['data']['items']
>[number];
export type AdContest = Pick<Challenge, 'id' | 'title' | 'endDate' | 'posterUrl' | 'thumbnailUrl'>;

/** AI 추천 맨 앞 광고에 띄울 공모전을 하나 고르는 목록(BIZ·관리자 공용). */
export function AdContestList({
  contests,
  value,
  onChange,
  message,
}: {
  contests: AdContest[];
  value: string;
  onChange: (contest: AdContest) => void;
  /** 목록이 비었을 때 안내(로딩·오류·결과 없음). */
  message: string;
}) {
  const name = useId();
  if (contests.length === 0) return <Empty role="status">{message}</Empty>;
  return (
    <List role="radiogroup" aria-label="광고할 공모전">
      {contests.map((contest) => {
        const image = contest.thumbnailUrl ?? contest.posterUrl;
        return (
          <Option key={contest.id} selected={contest.id === value}>
            <input
              type="radio"
              name={name}
              aria-label={contest.title}
              checked={contest.id === value}
              onChange={() => onChange(contest)}
            />
            <Thumb>
              {/* eslint-disable-next-line @next/next/no-img-element -- 업로드·외부 URL(호스트가 환경별로 다름)이라 next/image 최적화 대상이 아니다. */}
              {image ? <img src={image} alt="" /> : null}
            </Thumb>
            <Text>
              <strong title={contest.title}>{contest.title}</strong>
              <small>접수 마감 {formatDateDotKst(contest.endDate)}</small>
            </Text>
          </Option>
        );
      })}
    </List>
  );
}

const List = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  maxHeight: 280,
  overflowY: 'auto',
});
const Option = styled('label', { shouldForwardProp: (prop) => prop !== 'selected' })<{
  selected: boolean;
}>(({ selected }) => ({
  display: 'flex',
  flexShrink: 0,
  alignItems: 'center',
  gap: 10,
  padding: 8,
  border: `1px solid ${selected ? c.primary : c.gray200}`,
  borderRadius: 8,
  background: c.white,
  cursor: 'pointer',
  '&:hover': { background: c.gray100 },
  '& input': { margin: 0, accentColor: c.primary },
}));
const Thumb = styled.span({
  flexShrink: 0,
  width: 44,
  height: 44,
  overflow: 'hidden',
  borderRadius: 6,
  background: c.gray100,
  '& img': { display: 'block', width: '100%', height: '100%', objectFit: 'cover' },
});
const Text = styled.span({
  display: 'grid',
  gap: 2,
  minWidth: 0,
  '& strong': {
    ...textStyle.subtitle,
    color: c.gray900,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  '& small': { ...textStyle.metaText, color: c.gray500 },
});
const Empty = styled.p({
  margin: 0,
  padding: '20px 0',
  textAlign: 'center',
  color: c.gray500,
  ...textStyle.caption,
});
