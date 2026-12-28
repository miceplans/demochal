/** 카드 호버 시 썸네일 이미지만 살짝 확대한다. 이미지를 감싼 영역에 overflow: hidden이 있어야 한다. */
export const thumbnailZoom = (image: string) => ({
  [`& ${image}`]: { transition: 'transform 0.3s ease' },
  // 터치 기기에서 탭한 뒤 확대가 남지 않게 하고, 모션 줄이기 설정을 존중한다.
  '@media (hover: hover) and (prefers-reduced-motion: no-preference)': {
    [`&:hover ${image}`]: { transform: 'scale(1.05)' },
  },
});
