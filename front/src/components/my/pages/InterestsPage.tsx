'use client';
import { useMemo, useState } from 'react';
import styled from '@emotion/styled';
import { useQueryClient } from '@tanstack/react-query';
import { MyShell } from '@/components/common/UserShell';
import {
  Button,
  Chip,
  DesktopOnly,
  Heading,
  Muted,
  Stack,
  Title,
  Wrap,
} from '@/components/common/Primitives';
import { SURVEY_SECTIONS } from '@/components/auth/SurveyQuestions';
import { useToast } from '@/components/common/Toast';
import { generated } from '@semochal/api-client';
import { colors as c, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';

type Lists = [string[], string[], string[]];
const EMPTY_LISTS: Lists = [[], [], []];

export function InterestsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  // 설문 결과(분야·참여 목적·도전 종류)는 서버 값이 기준이다. 브라우저에 남은 기본값이나 다른 계정의
  // 값으로 덮어쓰지 않도록, 서버 값을 받은 뒤에만 편집/저장할 수 있게 한다.
  const interestsQuery = generated.useGetInterests();
  const serverData = interestsQuery.data?.data;
  const server = useMemo<Lists | undefined>(
    () =>
      serverData
        ? [serverData.categories ?? [], serverData.purposes ?? [], serverData.challengeTypes ?? []]
        : undefined,
    [serverData],
  );
  const [edited, setEdited] = useState<Lists | null>(null);
  const selections = edited ?? server ?? EMPTY_LISTS;
  const ready = interestsQuery.isSuccess;
  const saveInterests = generated.useSaveInterests();
  // 예전 설문 어휘('IT/SW', '상금이 목적이예요' 등)처럼 지금 선택지에 없는 서버 값도 칩으로 보여
  // 해제/재선택할 수 있게 한다. 이 화면에서 본 서버 값을 누적해 두어, 해제·저장 후 재조회돼
  // 서버 목록에서 빠져도 칩이 사라지지 않는다.
  const extrasOf = (lists: Lists | undefined, prev: Lists): Lists =>
    SURVEY_SECTIONS.map((section, i) => {
      const options = new Set(section.options);
      return [...new Set([...(prev[i] ?? []), ...(lists?.[i] ?? [])])].filter(
        (x) => !options.has(x),
      );
    }) as Lists;
  // 파생 상태 조정 패턴: 서버 목록이 바뀌는 렌더에서만 누적 값을 갱신한다.
  // 같은 내용의 새 응답 객체로는 다시 계산하지 않도록 내용(JSON)으로 비교한다.
  const serverKey = server ? JSON.stringify(server) : '';
  const [seen, setSeen] = useState<{ key: string; extras: Lists }>(() => ({
    key: serverKey,
    extras: extrasOf(server, EMPTY_LISTS),
  }));
  if (serverKey !== seen.key) setSeen({ key: serverKey, extras: extrasOf(server, seen.extras) });

  const toggle = (index: number, value: string) => {
    if (!ready) return;
    const next = selections.map((list, i) =>
      i !== index
        ? list
        : list.includes(value)
          ? list.filter((x) => x !== value)
          : [...list, value],
    ) as Lists;
    setEdited(next);
  };
  // 빈 섹션은 저장하지 않는다. 빈 관심분야가 저장되면 GET /interests의 온보딩 설문
  // 폴백이 다시 발동해, 사용자가 비우려던 관심분야가 되살아난다(서버도 1개 이상 요구).
  const complete = selections.every((list) => list.length > 0);
  const save = () => {
    if (!ready || !complete) return;
    const [categories, purposes, challengeTypes] = selections;
    saveInterests.mutate(
      { data: { categories, purposes, challengeTypes } },
      {
        onSuccess: () => {
          toast.success('관심분야를 저장했어요');
          void queryClient.invalidateQueries({ queryKey: generated.getGetInterestsQueryKey() });
          void queryClient.invalidateQueries({
            queryKey: generated.getListRecommendedChallengesQueryKey(),
          });
          // 합격확률순 목록도 관심분야로 순서를 정하므로 다시 받는다.
          void queryClient.invalidateQueries({ queryKey: generated.getListChallengesQueryKey() });
        },
        onError: () => toast.error('관심분야를 저장하지 못했어요. 다시 시도해주세요.'),
      },
    );
  };
  return (
    <MyShell title="관심분야 설정">
      <Stack gap={24}>
        <DesktopOnly>
          <Title>관심분야 설정</Title>
        </DesktopOnly>
        <IntroText>관심 있는 분야를 선택하면 맞춤 챌린지와 팀 모집을 추천해드려요</IntroText>
        {/* 온보딩에서 고른 활동(나이대)과 직업(신분). 활동은 저장을 시작하기 전 가입자에겐 없다. */}
        <ProfileFacts>
          <div>
            <dt>나이대</dt>
            <dd>{serverData?.activity ?? '-'}</dd>
          </div>
          <div>
            <dt>신분</dt>
            <dd>{serverData?.occupation ?? '-'}</dd>
          </div>
        </ProfileFacts>
        {/* 온보딩 설문과 같은 질문·선택지(SURVEY_SECTIONS)를 마이페이지 기본 Chip 크기로 그린다. */}
        {SURVEY_SECTIONS.map((section, i) => (
          <Stack key={section.key} gap={12}>
            <Heading>{section.title.join(' ')}</Heading>
            <InterestOptions>
              {[...section.options, ...(seen.extras[i] ?? [])].map((option) => {
                const selected = selections[i]?.includes(option) ?? false;
                return (
                  <Chip
                    key={option}
                    selected={selected}
                    aria-pressed={selected}
                    disabled={!ready}
                    onClick={() => toggle(i, option)}
                  >
                    {option}
                  </Chip>
                );
              })}
            </InterestOptions>
          </Stack>
        ))}
        {interestsQuery.isError && <Muted>관심분야를 불러오지 못했어요. 새로고침해주세요.</Muted>}
        <WideButton onClick={save} disabled={!ready || !complete || saveInterests.isPending}>
          저장하기
        </WideButton>
      </Stack>
    </MyShell>
  );
}

// Styles are kept together at the bottom so page behavior and layout definitions remain separate.
const IntroText = styled.p({ fontSize: mobileFontSize(15) });
const InterestOptions = styled(Wrap)({ maxWidth: 550 });
const WideButton = styled(Button)({ width: 160 });
const ProfileFacts = styled.dl({
  display: 'flex',
  gap: 24,
  margin: 0,
  '& > div': { display: 'flex', gap: 8 },
  '& dt': { ...textStyle.caption, color: c.gray500 },
  '& dd': { ...textStyle.caption, margin: 0, color: c.gray900, fontWeight: 600 },
});
