'use client';
import styled from '@emotion/styled';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { weDidPosters } from '@/data/we-did-posters';

export const WeDidTitle = styled.h2({
  ...textStyle.display,
  textAlign: 'center',
  marginBottom: 28,
});
// 장수가 열 수로 나누어떨어지지 않아도 마지막 줄이 가운데 오도록 flex로 배치한다.
const PosterGrid = styled.ul({
  '--columns': 6,
  '--gap': '16px',
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  gap: 'var(--gap)',
  margin: 0,
  padding: 0,
  listStyle: 'none',
  '& > li': {
    width: 'calc((100% - var(--gap) * (var(--columns) - 1)) / var(--columns) - 0.01px)',
  },
  '@media (max-width: 768px)': { '--columns': 3, '--gap': '8px' },
});
const Poster = styled.img({
  display: 'block',
  width: '100%',
  height: 'auto',
  aspectRatio: '640 / 906',
  objectFit: 'cover',
  borderRadius: 6,
  border: `0.5px solid ${c.gray200}`,
});
const Section = styled.section({ width: '100%', maxWidth: 1100 });

export function WeDidGrid() {
  return (
    <PosterGrid>
      {weDidPosters.map((poster) => (
        <li key={poster.image}>
          <Poster src={poster.image} alt={`${poster.title} 포스터`} loading="lazy" />
        </li>
      ))}
    </PosterGrid>
  );
}

export function WeDidSection() {
  return (
    <Section>
      <WeDidTitle>we did</WeDidTitle>
      <WeDidGrid />
    </Section>
  );
}
