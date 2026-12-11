'use client';
import styled from '@emotion/styled';
import { colors as c, mobile, mobileFontSize, shadows } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { weDidPosters } from '@/data/we-did-posters';

const Heading = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  marginBottom: 40,
  textAlign: 'left',
  [mobile]: { marginBottom: 24 },
});
const Title = styled.h2({
  ...textStyle.display,
  fontSize: mobileFontSize(40),
  fontWeight: 700,
  color: c.gray900,
  [mobile]: { fontSize: mobileFontSize(27) },
});
const Subtitle = styled.p({
  ...textStyle.display,
  color: c.primary,
  [mobile]: { fontSize: mobileFontSize(16) },
});
const PosterGrid = styled.ul({
  display: 'grid',
  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
  gap: '40px 28px',
  margin: 0,
  padding: 0,
  listStyle: 'none',
  '@media (max-width: 768px)': {
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: '28px 12px',
  },
});
const Poster = styled.img({
  display: 'block',
  width: '100%',
  height: 'auto',
  aspectRatio: '4 / 5',
  objectFit: 'cover',
  objectPosition: 'top',
  borderRadius: 6,
  boxShadow: shadows.card,
});
const PosterTitle = styled.p({
  ...textStyle.h3,
  color: c.gray900,
  marginTop: 14,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
const PosterHost = styled.p({ ...textStyle.metaText, color: c.gray500, marginTop: 4 });
const Section = styled.section({ width: '100%', maxWidth: 1100 });

export function WeDidHeading() {
  return (
    <Heading>
      <Title>진행한 공모전</Title>
      <Subtitle>공공기관·기업과 함께한 공모전과 해커톤</Subtitle>
    </Heading>
  );
}

export function WeDidGrid() {
  return (
    <PosterGrid>
      {weDidPosters.map((poster) => (
        <li key={poster.image}>
          <Poster src={poster.image} alt={`${poster.title} 포스터`} loading="lazy" />
          <PosterTitle title={poster.title}>{poster.title}</PosterTitle>
          {poster.host && <PosterHost>{poster.host}</PosterHost>}
        </li>
      ))}
    </PosterGrid>
  );
}

export function WeDidSection() {
  return (
    <Section>
      <WeDidHeading />
      <WeDidGrid />
    </Section>
  );
}
