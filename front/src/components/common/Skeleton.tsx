'use client';

import styled from '@emotion/styled';
import { keyframes } from '@emotion/react';
import { colors as c } from '@/styles/design';

const shimmer = keyframes({
  '0%': { backgroundPosition: '100% 0' },
  '100%': { backgroundPosition: '-100% 0' },
});

/** 로딩 스켈레톤 공통 블록. 카드 형태는 각 화면에서 이 블록을 조합해 만든다(ExplorePage·홈·biz 공고 목록 공유). */
export const Shimmer = styled.div({
  height: 12,
  borderRadius: 6,
  background: `linear-gradient(90deg, ${c.gray100} 25%, ${c.gray50} 50%, ${c.gray100} 75%)`,
  backgroundSize: '200% 100%',
  animation: `${shimmer} 1.4s ease-in-out infinite`,
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
});

/** 스켈레톤 묶음을 감싸 로딩 상태를 role="status" + aria-label로 알린다. */
export const SkeletonStatus = styled.div({ width: '100%' });
