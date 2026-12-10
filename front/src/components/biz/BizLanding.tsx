'use client';
import { useEffect, useRef, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import styled from '@emotion/styled';
import { colors as c, mobile, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import {
  BizGlobalStyles,
  BizFooter,
  BizLink,
  BizLandingHeader,
  Logo,
} from '@/components/biz/BizShell';
import { BizOperationsPage } from '@/features/biz/components/BizOperationsPage';
import { DriftWall, type DriftWallItem } from '@/components/biz/DriftWall';
import { operationSteps, serviceCards } from '@/data/biz-design';
import { weDidPosters } from '@/data/we-did-posters';

const Hero = styled.section({
  background:
    'var(--SEMO-Gradient, radial-gradient(92.85% 92.82% at 50% 88.52%, rgba(255, 255, 255, 0.00) 65.22%, #FEFFDC 76.92%, #006FFF 91.35%, #191F28 100%))',
  padding: '120px 80px',
  display: 'flex',
  minHeight: '100vh',
  flexDirection: 'column',
  justifyContent: 'center',
  gap: 120,
});
const HeroCopy = styled.div({ display: 'flex', flexDirection: 'column', gap: 36 });
const HeroTitle = styled.h1({ ...textStyle.display, fontWeight: 400 });
const BrandRow = styled.div({ display: 'flex', alignItems: 'center', gap: 36 });
const CtaRow = styled.div({ display: 'flex', gap: 16 });
const Join = styled(BizLink)({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 180,
  height: 52,
  borderRadius: 6,
  background: c.primary,
  color: c.white,
  ...textStyle.subtitle,
  fontSize: mobileFontSize(18),
});
const Consult = styled.button({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 180,
  height: 52,
  borderRadius: 6,
  background: c.white,
  border: `0.5px solid ${c.gray200}`,
  ...textStyle.overline,
  fontSize: mobileFontSize(17),
});
const FlowLabel = styled.span({ ...textStyle.overline, color: c.gray700 });
const Intro = styled.section({
  background:
    'linear-gradient(180deg, #ffffff 0%, #f0f4fb 10%, #c8d8f6 20%, #40589a 30%, #191f28 40%, #0b0c13 58%, #101018 76%, #ffffff 100%)',
  minHeight: '132vh',
  position: 'relative',
  overflow: 'hidden',
  scrollSnapAlign: 'start',
  [mobile]: { minHeight: 'auto' },
});
const IntroTitle = styled.h2({ ...textStyle.display, color: c.white });
const Cards = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
  gap: 28,
  [mobile]: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 },
});
const Card = styled.div({
  border: `0.5px solid ${c.gray500}`,
  borderRadius: 12,
  background: c.white,
  padding: 20,
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
});
const CardTitle = styled.h3(textStyle.h3);
const CardDesc = styled.p({ ...textStyle.metaText, color: c.gray700 });
const Ops = styled.section({
  padding: '120px 80px',
  display: 'flex',
  flexDirection: 'column',
  gap: 28,
});
const Inquiry = styled.section({
  padding: '120px 80px',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'stretch',
  '& > *': { minWidth: 0 },
  [mobile]: { padding: '80px 16px' },
});
const WeDid = styled.section({
  padding: '0 80px 120px',
  [mobile]: { padding: '0 16px 80px' },
});
const WeDidTitle = styled.h2({ ...textStyle.display, textAlign: 'center', marginBottom: 28 });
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
const OpsTitle = styled.h2(textStyle.display);
const OpsGrid = styled.div({
  display: 'grid',
  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
  gap: 18,
});
const OpsTile = styled.div({
  height: 176,
  background: c.surface,
  borderRadius: 6,
  position: 'relative',
  ...textStyle.display,
  fontWeight: 700,
  padding: '18px 16px',
});
const OpsTileIcon = styled.img({
  position: 'absolute',
  right: 16,
  bottom: 14,
  width: 'auto',
  height: 76,
  maxWidth: '55%',
  objectFit: 'contain',
  objectPosition: 'right bottom',
});

const Reveal = styled.div<{ visible: boolean }>(({ visible }) => ({
  '& [data-reveal-item]': {
    opacity: visible ? 1 : 0,
    transform: visible ? 'translateY(0)' : 'translateY(28px)',
    transition:
      'opacity 620ms cubic-bezier(0.22, 1, 0.36, 1), transform 620ms cubic-bezier(0.22, 1, 0.36, 1)',
  },
  '& [data-reveal-item]:nth-of-type(2)': { transitionDelay: visible ? '100ms' : '0ms' },
  '& [data-reveal-item]:nth-of-type(3)': { transitionDelay: visible ? '200ms' : '0ms' },
  '& [data-reveal-item]:nth-of-type(4)': { transitionDelay: visible ? '300ms' : '0ms' },
  '& [data-reveal-item]:nth-of-type(5)': { transitionDelay: visible ? '400ms' : '0ms' },
  '@media (prefers-reduced-motion: reduce)': {
    '& [data-reveal-item]': {
      opacity: 1,
      transform: 'none',
      transition: 'none',
    },
  },
}));

function RevealOnScroll({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.14 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <Reveal ref={ref} visible={visible} className={className}>
      {children}
    </Reveal>
  );
}

function Parallax({
  speed,
  style,
  children,
  ...rest
}: { speed: number } & ComponentPropsWithoutRef<'div'>) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) return;

    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    let raf = 0;
    let translate = 0;
    let active = false;

    const update = () => {
      raf = 0;
      const viewport = window.innerHeight;
      const rect = node.getBoundingClientRect();
      const top = rect.top - translate;
      const progress = Math.min(1, Math.max(0, (viewport - top) / (viewport + rect.height)));
      translate = (progress * 2 - 1) * viewport * -speed;
      node.style.transform = `translate3d(0, ${translate}px, 0)`;
    };
    const schedule = () => {
      if (active && raf === 0) raf = requestAnimationFrame(update);
    };
    const sync = () => {
      active = !media.matches;
      if (active) {
        update();
        return;
      }
      if (raf !== 0) cancelAnimationFrame(raf);
      raf = 0;
      translate = 0;
      node.style.transform = '';
    };

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    media.addEventListener('change', sync);
    sync();
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      media.removeEventListener('change', sync);
      if (raf !== 0) cancelAnimationFrame(raf);
    };
  }, [speed]);

  return (
    <div ref={ref} style={{ willChange: 'transform', ...style }} {...rest}>
      {children}
    </div>
  );
}

const IntroReveal = styled(RevealOnScroll)({
  display: 'flex',
  flexDirection: 'column',
  gap: 64,
  zIndex: 1,
  minHeight: '100vh',
  padding: '80px',
  justifyContent: 'center',
  alignItems: 'center',
  position: 'sticky',
  top: 0,
  '& > *': { width: '100%', maxWidth: 1200 },
  [mobile]: { minHeight: 'auto', padding: '120px 16px', position: 'relative', gap: 36 },
});
const OpsReveal = styled(RevealOnScroll)({
  display: 'flex',
  flexDirection: 'column',
  gap: 28,
});
const IntroBackdrop = styled(Parallax)({
  position: 'absolute',
  inset: '-3% 0',
  pointerEvents: 'none',
  zIndex: 0,
  '& > div': { height: '100%' },
  WebkitMaskImage:
    'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.94) 32%, #000000 46%, #000000 64%, rgba(0,0,0,0.86) 78%, transparent 100%)',
  maskImage:
    'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.94) 32%, #000000 46%, #000000 64%, rgba(0,0,0,0.86) 78%, transparent 100%)',
});

const marketingWallItems: DriftWallItem[] = [
  {
    image: '/assets/marketing/20260106094601_b8e20646fcbee92c1af44d84c36a93b7.webp',
    title: '행사 현장',
  },
  {
    image: '/assets/marketing/20260106092933_3ebed32cf4087a5572de6508f7f03ba4.webp',
    title: '행사 프로그램',
  },
  {
    image: '/assets/marketing/20260106093101_bbbe2da73ae39d285be65d0a7036e17b.webp',
    title: '참가자 경험',
  },
  {
    image: '/assets/marketing/20260106094035_287ee8162ac77e2c1b3ae85dae5891db.webp',
    title: '브랜드 이벤트',
  },
  {
    image: '/assets/marketing/20260106093234_fdad2fc1267991ab5ad848ba0520f1fb.webp',
    title: '무대 행사',
  },
  {
    image: '/assets/marketing/20260105165859_22a1a3377c734cf7b25b82acd1b5427c.webp',
    title: '현장 운영',
  },
  {
    image: '/assets/marketing/20260106095026_bf2f23432086c175d5a891272f4739d2.webp',
    title: '행사 공간',
  },
  {
    image: '/assets/marketing/20250211134854_7cb7bfcaa55a265897a1510943a43a60.webp',
    title: '행사 네트워크',
  },
];
const operationIcons = [
  '/assets/landing-icons/landing-documents.webp',
  '/assets/landing-icons/landing-megaphone.webp',
  '/assets/landing-icons/landing-applicant.webp',
  '/assets/landing-icons/landing-check.webp',
  '/assets/landing-icons/landing-award.webp',
  '/assets/landing-icons/landing-person.webp',
];

export function BizLanding() {
  useEffect(() => {
    document.documentElement.classList.add('biz-landing-scroll');
    return () => document.documentElement.classList.remove('biz-landing-scroll');
  }, []);

  return (
    <>
      {BizGlobalStyles}
      <BizLandingHeader />
      <RevealOnScroll>
        <Hero>
          <HeroCopy data-reveal-item>
            <HeroTitle>쉬운 행사 관리</HeroTitle>
            <BrandRow>
              <Logo size={80} />
              <span style={{ ...textStyle.display, fontSize: mobileFontSize(48) }}>
                에서 시작해보세요!
              </span>
            </BrandRow>
          </HeroCopy>
          <CtaRow data-reveal-item>
            <Join href="/login">지금 가입하기</Join>
            <Consult
              type="button"
              onClick={() =>
                document.getElementById('inquiry')?.scrollIntoView({
                  behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                    ? 'auto'
                    : 'smooth',
                })
              }
            >
              운영 문의하기
            </Consult>
          </CtaRow>
        </Hero>
      </RevealOnScroll>
      <Intro>
        <IntroBackdrop speed={-0.22} aria-hidden>
          <DriftWall items={marketingWallItems} />
        </IntroBackdrop>
        <IntroReveal>
          <div data-reveal-item style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
            <IntroTitle>등록부터 홍보, 성과 확인, 운영대행까지 연결됩니다</IntroTitle>
          </div>
          <Cards>
            {serviceCards.map((card, index) => (
              <Parallax speed={0.04 + index * 0.025} key={card.title}>
                <Card data-reveal-item>
                  <CardTitle>{card.title}</CardTitle>
                  <CardDesc>{card.desc}</CardDesc>
                </Card>
              </Parallax>
            ))}
          </Cards>
        </IntroReveal>
      </Intro>
      <Ops>
        <OpsReveal>
          <div data-reveal-item style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <FlowLabel>운영대행 서비스</FlowLabel>
            <OpsTitle>기획부터 결과 보고까지 필요한 단계만 말길 수 있습니다</OpsTitle>
          </div>
          <OpsGrid>
            {operationSteps.map((step, index) => (
              <OpsTile data-reveal-item key={step}>
                {step}
                <OpsTileIcon src={operationIcons[index]} alt="" aria-hidden />
              </OpsTile>
            ))}
          </OpsGrid>
        </OpsReveal>
      </Ops>
      <Inquiry id="inquiry">
        <RevealOnScroll>
          <div data-reveal-item>
            <BizOperationsPage titleAs="h2" />
          </div>
        </RevealOnScroll>
      </Inquiry>
      <WeDid>
        <RevealOnScroll>
          <div data-reveal-item>
            <WeDidTitle>we did</WeDidTitle>
          </div>
        </RevealOnScroll>
        {/* 그리드가 화면보다 훨씬 길어 노출 비율 임계값을 못 넘길 수 있으므로 등장 효과 밖에 둔다. */}
        <PosterGrid>
          {weDidPosters.map((poster) => (
            <li key={poster.image}>
              <Poster src={poster.image} alt={`${poster.title} 포스터`} loading="lazy" />
            </li>
          ))}
        </PosterGrid>
      </WeDid>
      <BizFooter />
    </>
  );
}
