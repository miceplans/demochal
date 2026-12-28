import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContestCard } from './ContestCard';

const savedIds = vi.hoisted(() => ({ current: new Set<string>() }));
vi.mock('@/features/bookmarks/useBookmarks', () => ({
  isBookmarkableId: () => true,
  useBookmarks: () => ({
    bookmarks: [...savedIds.current].map((id) => ({ id })),
    toggleBookmark: vi.fn(),
    isToggling: false,
  }),
}));

describe('ContestCard poster link', () => {
  afterEach(() => {
    savedIds.current.clear();
    cleanup();
  });

  it('uses a block detail link so the mobile poster can fill the card width', () => {
    render(
      <ContestCard
        contest={{
          id: 'contest-1',
          title: '모바일 포스터 테스트',
          category: '디자인',
          days: 3,
          posterUrl: '/poster.png',
        }}
        href="/contests/contest-1"
      />,
    );

    const posterLink = screen.getByRole('link', { name: '모바일 포스터 테스트 상세' });
    expect(posterLink).toBeTruthy();
    expect(getComputedStyle(posterLink).display).toBe('block');
  });

  it('썸네일 URL이 있으면 썸네일을, 없으면 포스터를 폰백으로 보여준다', () => {
    const base = {
      id: 'contest-1',
      title: '썸네일 테스트',
      category: '디자인',
      days: 3,
      posterUrl: '/poster.png',
    };
    const { container, unmount } = render(
      <ContestCard contest={base} href="/contests/contest-1" />,
    );
    expect(container.querySelector('.artwork img')?.getAttribute('src')).toBe('/poster.png');
    unmount();

    const second = render(
      <ContestCard contest={{ ...base, thumbnailUrl: '/thumb.webp' }} href="/contests/contest-1" />,
    );
    expect(second.container.querySelector('.artwork img')?.getAttribute('src')).toBe('/thumb.webp');
  });

  it('조회수·하트 수가 있으면 하트 버튼 옆에 표시하고, 없으면 숨긴다', () => {
    const base = { id: 'contest-1', title: '카운트 테스트', category: '디자인', days: 3 };
    const withCounts = render(
      <ContestCard
        contest={{ ...base, viewCount: 12345, likeCount: 7 }}
        href="/contests/contest-1"
        variant="poster"
      />,
    );
    expect(screen.getByLabelText('하트 7개').textContent).toBe('7');
    expect(screen.getByLabelText('조회수 12345회').textContent).toBe('1.2만');
    withCounts.unmount();

    render(<ContestCard contest={base} href="/contests/contest-1" variant="poster" />);
    expect(screen.queryByLabelText(/하트 \d+개/)).toBeNull();
    expect(screen.queryByLabelText(/조회수/)).toBeNull();
  });

  it('마감된 챌린지에만 마감 안내 문구를 보여준다', () => {
    const base = { id: 'contest-1', title: '마감 테스트', category: '디자인', days: 0 };
    const closed = render(
      <ContestCard contest={{ ...base, closed: true }} href="/contests/contest-1" />,
    );
    expect(screen.getByText('마감된 공고입니다.')).toBeTruthy();
    closed.unmount();

    render(<ContestCard contest={base} href="/contests/contest-1" />);
    expect(screen.queryByText('마감된 공고입니다.')).toBeNull();
  });

  it('복수 분야를 개별 태그로 나눠 표시한다', () => {
    render(
      <ContestCard
        contest={{
          id: 'contest-1',
          title: '복수 분야 테스트',
          category: 'IT/SW, 디자인,,IT/SW',
          days: 3,
        }}
        href="/contests/contest-1"
      />,
    );

    expect(screen.getAllByText('IT/SW')).toHaveLength(1);
    expect(screen.getAllByText('디자인')).toHaveLength(1);
  });

  it('모바일 카드는 태그 줄과 조회수·하트 줄을 나누고 태그를 한 줄 높이로 고정한다', () => {
    render(
      <ContestCard
        contest={{
          id: 'contest-1',
          title: '태그 높이 테스트',
          category: 'IT/SW, 디자인, 마케팅/광고, 영상/콘텐츠',
          days: 3,
          viewCount: 10,
        }}
        href="/contests/contest-1"
        simple
      />,
    );

    const tags = screen.getByLabelText('분야');
    const stats = screen.getByLabelText('조회수 10회').parentElement;
    expect(tags.parentElement?.className).toBe('meta');
    expect(stats?.parentElement).toBe(tags.parentElement);
    const mobileRules = Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules))
      .filter((rule): rule is CSSMediaRule => rule instanceof CSSMediaRule)
      .filter((rule) => rule.conditionText.includes('max-width: 480px'))
      .flatMap((rule) => Array.from(rule.cssRules) as CSSStyleRule[])
      .filter((rule) =>
        Array.from(tags.classList).some((name) => rule.selectorText === `.${name}`),
      );
    expect(mobileRules.some((rule) => rule.style.height === '21px')).toBe(true);
  });

  it.each(['simple', 'row', 'horizontal'])('%s 카드에서 긴 단어도 줄바꿈한다', (mode) => {
    const title = 'A'.repeat(100);
    render(
      <ContestCard {...{ [mode]: true }} contest={{ id: 'c', title, category: '기획', days: 3 }} />,
    );
    const style = getComputedStyle(screen.getByRole('heading', { name: title }));
    expect(style.overflowWrap).toBe('anywhere');
    expect(style.webkitLineClamp).toBeFalsy();
  });

  it('긴 제목은 자동 줄바꿈와 전체 제목 title 속성을 가진다', () => {
    const longTitle = '2026년 전국 대학생을 위한 아주 긴 제목의 공모전 챌린지';
    render(
      <ContestCard
        contest={{ id: 'contest-1', title: longTitle, category: '디자인', days: 5 }}
        href="/contests/contest-1"
      />,
    );

    const heading = screen.getByRole('heading', { name: longTitle });
    expect(heading.getAttribute('title')).toBe(longTitle);
    expect(getComputedStyle(heading).webkitLineClamp).toBeFalsy();
    expect(getComputedStyle(heading).overflowWrap).toBe('anywhere');
    expect(getComputedStyle(heading).whiteSpace).not.toBe('nowrap');
  });

  it('진행 중 공모전은 호버 D-Day 배지를 렌더링하고 마감 공모전은 렌더링하지 않는다', () => {
    const { unmount } = render(
      <ContestCard
        contest={{ id: 'contest-1', title: '진행 공모전', category: '기획', days: 4 }}
        href="/contests/contest-1"
      />,
    );
    expect(screen.getByTestId('card-hover-dday').textContent).toBe('D-4');
    unmount();

    render(
      <ContestCard
        contest={{ id: 'contest-1', title: '마감 공모전', category: '기획', days: 0, closed: true }}
        href="/contests/contest-1"
      />,
    );
    expect(screen.queryByTestId('card-hover-dday')).toBeNull();
  });

  it('poster 카드도 자동 줄바꿈와 title 속성을 가지고, list 카드는 2줄 본문이 들어가는 높이를 가진다', () => {
    const longTitle = '아주 긴 제목의 공모전이 목록 카드에서도 넘치지 않고 표시되는지 확인';
    const poster = render(
      <ContestCard
        contest={{ id: 'contest-1', title: longTitle, category: '기획', days: 3 }}
        variant="poster"
      />,
    );
    const posterHeading = screen.getByRole('heading', { name: longTitle });
    expect(posterHeading.getAttribute('title')).toBe(longTitle);
    expect(getComputedStyle(posterHeading).webkitLineClamp).toBeFalsy();
    expect(getComputedStyle(posterHeading).overflowWrap).toBe('anywhere');
    poster.unmount();

    const list = render(
      <ContestCard
        contest={{ id: 'contest-1', title: longTitle, category: '기획', days: 3 }}
        variant="list"
      />,
    );
    const listHeading = screen.getByRole('heading', { name: longTitle });
    expect(listHeading.getAttribute('title')).toBe(longTitle);
    expect(getComputedStyle(listHeading).webkitLineClamp).toBeFalsy();
    expect(getComputedStyle(listHeading).overflowWrap).toBe('anywhere');
    const listCard = list.container.querySelector('article')!;
    expect(getComputedStyle(listCard).minHeight).toBe('124px');
  });

  it('list 카드는 포스터 원본 비율과 무관하게 썸네일 높이를 고정하고 D-day를 제목 첫 줄에 맞춘다', () => {
    const { container } = render(
      <ContestCard
        contest={{
          id: 'contest-1',
          title: '목록 카드 레이아웃 테스트',
          category: '기획',
          days: 7,
          posterUrl: '/portrait-poster.png',
        }}
        variant="list"
      />,
    );
    const artwork = container.querySelector<HTMLElement>('.list-artwork')!;
    const artworkStyle = getComputedStyle(artwork);
    expect(artworkStyle.flexBasis).toBe('141px');
    expect(artworkStyle.height).toBe('98px');
    expect(artworkStyle.minHeight).toBe('0px');
    expect(artworkStyle.alignSelf).toBe('flex-start');

    const heading = screen.getByRole('heading', { name: '목록 카드 레이아웃 테스트' });
    expect(getComputedStyle(heading).minHeight).toBe('0px');

    const dday = screen.getByText('D-7');
    const titleRow = dday.parentElement!;
    expect(getComputedStyle(titleRow).alignItems).toBe('flex-start');
    expect(getComputedStyle(dday).lineHeight).toBe('20.25px');

    const listCard = container.querySelector('article')!;
    const mobileRules = Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules))
      .filter((rule): rule is CSSMediaRule => rule instanceof CSSMediaRule)
      .filter((rule) => rule.conditionText.includes('max-width: 480px'))
      .flatMap((rule) => Array.from(rule.cssRules) as CSSStyleRule[])
      .filter((rule) =>
        Array.from(listCard.classList).some(
          (name) => rule.selectorText === `.${name} .list-artwork`,
        ),
      );
    expect(mobileRules.some((rule) => rule.style.height === '100px')).toBe(true);
  });

  it('저장된 북마크는 aria-pressed=true와 채워진 하트를 보여준다', () => {
    savedIds.current.add('contest-1');
    render(
      <ContestCard
        contest={{ id: 'contest-1', title: '저장된 공모전', category: '기획', days: 3 }}
      />,
    );
    const button = screen.getByRole('button', { name: '저장된 공모전 북마크' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.querySelector('svg')?.getAttribute('fill')).toBe('#ff4d00');
  });

  it('호버 D-Day는 스크린리더 중복을 막고 hover/focus-within 및 터치 기기 규칙을 가진다', () => {
    const { container } = render(
      <ContestCard contest={{ id: 'contest-1', title: '호버 규칙', category: '기획', days: 3 }} />,
    );
    const badge = screen.getByTestId('card-hover-dday');
    expect(badge.getAttribute('aria-hidden')).toBe('true');

    const cardClass = container.querySelector('article')!.classList[0];
    const rules = Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules))
      .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule);
    expect(
      rules.some(
        (rule) =>
          rule.selectorText.includes(`.${cardClass}`) && rule.selectorText.includes(':hover'),
      ),
    ).toBe(true);
    expect(
      rules.some(
        (rule) =>
          rule.selectorText.includes(`.${cardClass}`) &&
          rule.selectorText.includes(':focus-within'),
      ),
    ).toBe(true);
    const touchMedia = Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules))
      .filter((rule): rule is CSSMediaRule => rule instanceof CSSMediaRule)
      .find((rule) => rule.conditionText.includes('hover: none'));
    expect(touchMedia?.cssText).toContain('display: none');
  });

  it.each([undefined, 'poster', 'list'] as const)(
    '호버하면 카드는 그대로 두고 썸네일 이미지만 확대한다(%s)',
    (variant) => {
      const { container } = render(
        <ContestCard
          variant={variant}
          contest={{ id: 'contest-1', title: '확대', category: '기획', days: 3 }}
        />,
      );
      const classes = Array.from(container.querySelector('article')!.classList);
      const hoverRules = Array.from(document.styleSheets)
        .flatMap((sheet) => Array.from(sheet.cssRules))
        .flatMap((rule) => (rule instanceof CSSMediaRule ? Array.from(rule.cssRules) : [rule]))
        .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule)
        .filter((rule) => classes.some((name) => rule.selectorText.includes(`.${name}:hover`)));
      expect(hoverRules.some((rule) => classes.includes(rule.selectorText.slice(1, -6)))).toBe(
        false,
      );
      const zoom = hoverRules.filter((rule) => rule.style.transform === 'scale(1.05)');
      expect(zoom.length).toBeGreaterThan(0);
      expect(zoom.every((rule) => rule.selectorText.endsWith(' img'))).toBe(true);
    },
  );

  it('카드 높이를 100%로 맞추고 조회수 눈 아이콘과 북마크 버튼을 함께 보여준다', () => {
    const { container } = render(
      <ContestCard
        contest={{
          id: 'contest-1',
          title: '높이 테스트',
          category: '기획',
          days: 2,
          viewCount: 42,
        }}
        href="/contests/contest-1"
      />,
    );
    const card = container.querySelector('article')!;
    expect(getComputedStyle(card).height).toBe('100%');
    expect(screen.getByLabelText('조회수 42회').querySelector('svg')).not.toBeNull();
    expect(
      screen.getByRole('button', { name: '높이 테스트 북마크' }).getAttribute('aria-pressed'),
    ).toBe('false');
  });
});

describe('ContestCard 기본 상세 링크', () => {
  afterEach(cleanup);

  const base = { title: '링크 테스트', category: '디자인', days: 3 };

  it('href가 없어도 서버 챌린지(UUID)는 실제 상세로 연결해 신청 링크에 challenge id가 실린다', () => {
    const id = '0b6f1c2e-3d4a-4b5c-8d9e-1f2a3b4c5d6e';
    render(<ContestCard contest={{ ...base, id }} />);
    expect(screen.getByRole('link', { name: '링크 테스트 상세' }).getAttribute('href')).toBe(
      `/contests/${id}`,
    );
  });

  it('href가 없고 상세가 없는 id면 탐색으로 연결한다', () => {
    render(<ContestCard contest={{ ...base, id: 'contest-1' }} />);
    expect(screen.getByRole('link', { name: '링크 테스트 상세' }).getAttribute('href')).toBe(
      '/explore',
    );
  });
});
