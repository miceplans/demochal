'use client';
import styled from '@emotion/styled';

const Image = styled.img({
  display: 'block',
  width: '100%',
  maxWidth: 1100,
  height: 'auto',
  margin: '0 auto',
});

export function OperationsIntro() {
  return (
    <Image
      src="/assets/biz-operations-intro.webp"
      width={2200}
      height={3112}
      alt="공모전 운영, 이제 세모챌에 맡기세요. 기획·설계, 홍보·모집, 운영·심사, 시상·보고까지 4단계로 대행합니다. 문의 051-783-1170, mice@miceplans.com"
      loading="lazy"
    />
  );
}
