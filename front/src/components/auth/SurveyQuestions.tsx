'use client';
import styled from '@emotion/styled';
import { colors as c, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';

// 온보딩 관심사 화면과 마이페이지 설문 결과 화면이 함께 쓰는 질문 섹션(Figma 온보딩 페이지 1808:9782).
export const ONBOARDING_INTERESTS = [
  'IT',
  '디자인',
  '영상',
  '문학',
  '창업',
  '과학',
  '광고',
  '음악',
  '취업',
  '사회공헌',
];
export const ONBOARDING_PURPOSES = [
  '포트폴리오를 쌓고 싶어요',
  '상금이 목적이에요',
  '취업·이직·스펙업에 활용하고 싶어요',
  '실력을 검증하고 새로운 걸 배우고 싶어요',
  '사람들과 네트워킹하고 싶어요',
];
export const ONBOARDING_CHALLENGES = ['공모전', '대외활동', '행사', '멘토링', '채용'];

export type Section = {
  key: string;
  title: readonly string[];
  options: readonly string[];
  /** 줄마다 놓을 칩 수(Figma 고정 줄 구성). null이면 한 줄에 하나씩 세로로 쌓는다. */
  rows: readonly number[] | null;
};
export const SURVEY_SECTIONS: readonly Section[] = [
  {
    key: 'interests',
    title: ['어떤 분야에', '관심이 있으신가요?'],
    options: ONBOARDING_INTERESTS,
    rows: [5, 5],
  },
  { key: 'purpose', title: ['참여 목적은 무엇인가요?'], options: ONBOARDING_PURPOSES, rows: null },
  {
    key: 'challenge',
    title: ['어떤 도전에', '관심이 있으신가요?'],
    options: ONBOARDING_CHALLENGES,
    rows: [3, 2],
  },
];

function chipRows(options: readonly string[], rows: readonly number[] | null): string[][] {
  if (!rows) return options.map((o) => [o]);
  const out: string[][] = [];
  let start = 0;
  for (const n of rows) {
    out.push(options.slice(start, start + n));
    start += n;
  }
  return out;
}

export const SurveyTitle = styled.h1({
  margin: 0,
  fontFamily: textStyle.h1.fontFamily,
  fontSize: mobileFontSize(30),
  fontWeight: 600,
  lineHeight: 'normal',
  color: c.gray900,
  '& span': { display: 'block' },
});
const Sections = styled.div({ display: 'flex', flexDirection: 'column', gap: 56 });
const SectionBox = styled.section({ display: 'flex', flexDirection: 'column', gap: 48 });
const Chips = styled.div<{ $column?: boolean }>(({ $column }) => ({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: $column ? 4.4 : 8,
}));
// Figma는 줄 구성을 고정해 둔다(둘째 줄이 콘텐츠 폭을 몇 px 넘는 것도 원본과 같다).
// 좁은 기기(<380px)에서만 줄바꿈을 허용해 칩이 화면 밖으로 잘리지 않게 한다.
const ChipRow = styled.div({
  display: 'flex',
  flexWrap: 'nowrap',
  gap: 5,
  '@media (max-width: 379px)': { flexWrap: 'wrap', rowGap: 8 },
});
const SurveyChip = styled.button({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  height: 34.5,
  maxWidth: '100%',
  padding: '0 13.7px',
  border: 0,
  borderRadius: 999,
  background: c.gray100,
  color: c.gray700,
  fontFamily: textStyle.h1.fontFamily,
  // 줄 구성이 Figma와 같도록 칩 글자는 모바일 +1px 보정 없이 원본 크기를 쓴다.
  fontSize: '16.418px',
  flexShrink: 0,
  fontWeight: 400,
  lineHeight: 'normal',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  cursor: 'pointer',
  transition: 'background 0.15s ease, color 0.15s ease, transform 0.1s ease',
  '&[aria-pressed="true"]': { background: c.primary, color: c.gray100, fontWeight: 600 },
  '&:active': { transform: 'scale(0.95)' },
  '&:disabled': { cursor: 'default', transform: 'none' },
});

/**
 * 분야·참여 목적·도전 종류 세 섹션을 Figma 줄 구성대로 그린다.
 * extraOptions는 선택지에 없는 예전 값(이전 버전 설문 어휘 등)으로, 섹션 끝에 칩으로 붙여 해제할 수 있게 한다.
 */
export function SurveyQuestions({
  selections,
  onToggle,
  extraOptions,
  sectionRef,
  disabled,
}: {
  selections: readonly (readonly string[])[];
  onToggle: (index: number, value: string) => void;
  extraOptions?: readonly (readonly string[])[];
  sectionRef?: (index: number, el: HTMLElement | null) => void;
  disabled?: boolean;
}) {
  return (
    <Sections>
      {SURVEY_SECTIONS.map((section, i) => {
        const chip = (option: string) => (
          <SurveyChip
            key={option}
            type="button"
            aria-pressed={selections[i]?.includes(option) ?? false}
            disabled={disabled}
            onClick={() => onToggle(i, option)}
          >
            {option}
          </SurveyChip>
        );
        const extras = extraOptions?.[i] ?? [];
        return (
          <SectionBox
            key={section.key}
            ref={sectionRef ? (el) => sectionRef(i, el) : undefined}
            aria-labelledby={`survey-${section.key}`}
          >
            <SurveyTitle id={`survey-${section.key}`} as={i === 0 ? 'h1' : 'h2'}>
              {section.title.map((line) => (
                <span key={line}>{line}</span>
              ))}
            </SurveyTitle>
            <Chips $column={!section.rows}>
              {chipRows(section.options, section.rows).map((row) => (
                <ChipRow key={row.join()}>{row.map(chip)}</ChipRow>
              ))}
              {extras.length > 0 && <ExtraRow>{extras.map(chip)}</ExtraRow>}
            </Chips>
          </SectionBox>
        );
      })}
    </Sections>
  );
}
const ExtraRow = styled.div({ display: 'flex', flexWrap: 'wrap', gap: 5 });
