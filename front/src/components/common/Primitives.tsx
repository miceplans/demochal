'use client';
import Image from 'next/image';
import styled from '@emotion/styled';
import { colors as c, shadows as s, mobile } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { Button as BaseButton } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import type { ElementType, ReactNode } from 'react';

const ICON_SOURCES: Record<string, string> = {
  imgS1Del: '/assets/icons/delete.svg',
  imgS2Del: '/assets/icons/s2-del.svg',
  imgAddSlotIc: '/assets/icons/add.svg',
  imgEditIc: '/assets/icons/edit.svg',
  imgGithub: '/assets/icons/github.svg',
  imgDescription24DpE3E3E3Fill0Wght300Grad0Opsz241: '/assets/icons/document.svg',
  imgTrophy24DpE3E3E3Fill0Wght300Grad0Opsz241: '/assets/icons/trophy.svg',
  imgLink1Icon: '/assets/icons/github.svg',
  imgLink2Icon: '/assets/icons/link-external.svg',
  imgLink3Icon: '/assets/icons/document.svg',
  imgCertificate: '/assets/icons/document.svg',
  imgToastSuccess: '/assets/icons/toast/check-icon.webp',
  imgToastError: '/assets/icons/toast/close-icon.webp',
  imgToastInfo: '/assets/icons/toast/info-icon.webp',
  imgImage2: '/assets/oauth/kakao-logo.webp',
  imgImage1: '/assets/oauth/google-logo.webp',
  imgImage3: '/assets/oauth/naver-logo.webp',
};
/** 북마크 하트. 저장(filled)이면 색을 채우고, 아니면 외곽선만 그린다. */
export function HeartIcon({ filled, size = 18 }: { filled: boolean; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill={filled ? c.red : 'none'}
      stroke={filled ? c.red : c.gray500}
      strokeWidth={2}
      strokeLinejoin="round"
    >
      <path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.3 3 5 6.3 5c2 0 3.7 1.1 4.7 2.7h2C14 6.1 15.7 5 17.7 5 21 5 23.1 8.3 21.6 11.8 19.5 16.400 12 21 12 21z" />
    </svg>
  );
}

/** 조회수 눈 아이콘(Material visibility). 색은 부모 color를 따른다. */
export function EyeIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M15.19,14.69q1.31-1.31 1.31-3.19T15.19,8.31T12,7T8.81,8.31T7.5,11.5t1.31,3.19T12,16t3.19-1.31Zm-5.1-1.28Q9.3,12.63 9.3,11.5t0.79-1.91T12,8.8t1.91,0.79q0.79,0.79 0.79,1.91t-0.79,1.91T12,14.2t-1.91-0.79ZM5.89,17.2q-2.76-1.8-4.36-4.75Q1.4,12.23 1.34,11.99T1.28,11.5t0.06-0.49t0.19-0.46Q3.13,7.6 5.89,5.8T12,4t6.11,1.8t4.36,4.75q0.13,0.22 0.19,0.46t0.06,0.49t-0.06,0.49q-0.06,0.24-0.19,0.46q-1.6,2.95-4.36,4.75T12,19T5.89,17.2ZM12,11.5Zm5.19,4.01q2.36-1.49 3.61-4.01q-1.25-2.53-3.61-4.01T12,6Q9.18,6 6.81,7.49T3.2,11.5q1.25,2.52 3.61,4.01T12,17t5.19-1.49Z" />
    </svg>
  );
}

/** 프로필 사진이 없을 때 쓰는 기본 사람 실루엣 아이콘. */
export function DefaultAvatarIcon({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <circle cx="20" cy="15" r="6.5" fill={c.gray500} />
      <path d="M6.5 37c1.6-7.2 7-10.5 13.5-10.5s11.9 3.3 13.5 10.5" fill={c.gray500} />
    </svg>
  );
}

const compactCount = new Intl.NumberFormat('ko-KR', {
  notation: 'compact',
  maximumFractionDigits: 1,
});
/** 조회수·하트 수 표기: 1,000 미만은 그대로, 이상은 '1.2천'·'3.4만'처럼 줄인다. */
export function formatCount(value: number) {
  return compactCount.format(Math.max(0, value));
}

export function Icon({
  name,
  size = 20,
  width,
  height,
  alt = '',
  className,
  src,
}: {
  name?: string;
  size?: number;
  width?: number;
  height?: number;
  alt?: string;
  className?: string;
  src?: string;
}) {
  const iconSrc = src ?? (name ? ICON_SOURCES[name] : undefined);
  if (!iconSrc) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- 크기가 CSS로 정해지는 아이콘(경로가 prop·상수로 조합됨)이라 next/image의 고정 크기 계약과 맞지 않는다.
    <img
      src={iconSrc}
      alt={alt}
      width={width ?? size}
      height={height ?? size}
      className={className}
      style={{ flexShrink: 0, objectFit: 'contain' }}
    />
  );
}
export const Button = styled(BaseButton, {
  shouldForwardProp: (prop) => !['tone', 'small'].includes(prop),
})<{ tone?: 'primary' | 'outline' | 'plain' | 'danger'; small?: boolean; as?: ElementType }>(
  ({ tone = 'primary', small }) => ({
    borderRadius: 8,
    border: `0.5px solid ${tone === 'plain' ? c.gray100 : tone === 'danger' ? c.red : c.primary}`,
    padding: small ? '6px 12px' : '12px 24px',
    background: tone === 'primary' ? c.primary : c.white,
    color:
      tone === 'primary'
        ? c.white
        : tone === 'outline'
          ? c.primary
          : tone === 'danger'
            ? c.red
            : c.gray700,
    fontSize: small ? textStyle.overline.fontSize : textStyle.buttonLabel.fontSize,
    fontWeight: 600,
    minHeight: small ? 28 : 44,
    '&:hover:not(:disabled)': { background: tone === 'primary' ? c.primaryHover : c.gray50 },
  }),
);
export const Input = styled.input({
  width: '100%',
  minWidth: 0,
  height: 44,
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 8,
  padding: '0 14px',
  background: c.white,
  transition: 'box-shadow 0.15s ease, border-color 0.15s ease',
  '&:hover:not(:focus)': { borderColor: c.gray300 },
  '&::placeholder': { color: c.gray500 },
  '&:focus': { outline: 'none', boxShadow: s.focus },
  '&[aria-invalid=true]': { borderColor: c.red },
});
export const Row = styled.div<{ gap?: number }>(({ gap = 12 }) => ({
  display: 'flex',
  alignItems: 'center',
  gap,
  minWidth: 0,
}));
export const Stack = styled.div<{ gap?: number }>(({ gap = 24 }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap,
  minWidth: 0,
}));
export const Wrap = styled.div({ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 });
export const Muted = styled.p({ ...textStyle.caption, color: c.gray500, lineHeight: 1.5 });
export const Title = styled.h1(textStyle.h1_2);
export const Heading = styled.h2({ ...textStyle.title, lineHeight: 1.4 });
export const SectionHeading = styled.h2(textStyle.h2_2);
export const Panel = styled.section({
  border: `0.5px solid ${c.gray100}`,
  borderRadius: 12,
  background: c.white,
  padding: 24,
  [mobile]: { padding: 16 },
});
export const Chip = styled.button<{ selected?: boolean }>(({ selected }) => ({
  border: `0.5px solid ${selected ? c.primary : c.gray100}`,
  borderRadius: 24,
  background: selected ? c.primary : c.white,
  color: selected ? c.white : c.gray700,
  ...textStyle.caption,
  padding: '8px 16px',
  cursor: 'pointer',
  transition:
    'background 0.15s ease, color 0.15s ease, border-color 0.15s ease, transform 0.1s ease',
  '&:hover': { background: selected ? c.primary : c.gray50 },
  '&:active': { transform: 'scale(0.93)' },
}));
export const Tag = styled(Badge)({
  ...textStyle.finePrint,
  lineHeight: 1.25,
});
export const DesktopOnly = styled.div({ [mobile]: { display: 'none !important' } });
export const MobileOnly = styled.div({ display: 'none', [mobile]: { display: 'block' } });
export const IconButton = styled.button({
  border: 0,
  background: 'transparent',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 4,
  borderRadius: 6,
  cursor: 'pointer',
  transition: 'background 0.15s ease, transform 0.1s ease',
  '&:hover': { background: c.gray50 },
  '&:active': { transform: 'scale(0.85)' },
  '&:disabled': { cursor: 'not-allowed' },
});
// 콘텐츠가 없을 때 보여주는 빈 상태 일러스트. 안내 문구 없이 이미지만 표시한다.
export function EmptyState({ width = 280 }: { width?: number }) {
  return (
    <EmptyStateWrapper>
      <Image
        src="/assets/empty-contents.webp"
        alt=""
        width={800}
        height={533}
        style={{ width: '100%', maxWidth: width, height: 'auto', display: 'block' }}
      />
    </EmptyStateWrapper>
  );
}
const EmptyStateWrapper = styled.div({
  display: 'flex',
  justifyContent: 'center',
  width: '100%',
  padding: '40px 0',
  [mobile]: { padding: '24px 0' },
  // 빈 상태가 등장할 때 갑작스럽게 나타나지 않도록 페이드인한다.
  animation: 'semo-empty-in 0.25s ease-out both',
  '@keyframes semo-empty-in': {
    from: { opacity: 0 },
    to: { opacity: 1 },
  },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
});
export function SectionHeader({ title, action }: { title: ReactNode; action?: ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <SectionHeading>{title}</SectionHeading>
      {action}
    </Row>
  );
}
export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={onChange}
      style={{
        width: 44,
        height: 24,
        padding: 2,
        border: 0,
        borderRadius: 20,
        background: checked ? c.primary : c.gray300,
        flexShrink: 0,
        transition: 'background 0.2s ease',
      }}
    >
      <span
        style={{
          display: 'block',
          width: 20,
          height: 20,
          borderRadius: '50%',
          background: c.white,
          transform: checked ? 'translateX(20px)' : 'none',
          transition: 'transform .2s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />
    </button>
  );
}
