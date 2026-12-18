'use client';
import { useId, useRef, type KeyboardEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import styled from '@emotion/styled';
import { CHALLENGE_THEMES, themeHref } from '@/components/categories/challenge-themes';
import { PASS_RATE_HREF } from '@/components/contests/explore-queries';
import { regionGroups, roles } from '@/data/user-design';
import { colors as c, shadows as s } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { RecentViewedMenuPanel } from './RecentViewedMenuPanel';

export type MegaMenuTab = 'ai' | 'explore' | 'teams' | 'people' | 'recent';
type MenuItem = { label: string; href: string; description?: string };
/** columns: 항목을 나눠 담을 열 수. 그룹 너비도 이 값에 비례한다. */
type MenuGroup = { title: string; columns?: number; items: MenuItem[] };

const toItems = (labels: string[], path: string, key: string): MenuItem[] =>
  labels.map((label) => ({ label, href: `${path}?${key}=${encodeURIComponent(label)}` }));
const regions = regionGroups.map((group) => group.label);

// Figma 1821:13320 · 1842:9435 · 1842:9450 · 1842:9465 — 탭별 메뉴 구성.
const TABS: { key: MegaMenuTab; label: string; groups: MenuGroup[] }[] = [
  {
    key: 'ai',
    label: 'AI 추천',
    groups: [
      {
        title: '공모전 추천',
        items: [
          {
            label: '나에게 맞는 공모전',
            description: '관심분야에 맞춰 골라드려요',
            href: '/#ai-recommend',
          },
          {
            label: '합격 확률 높은 공모전',
            description: '합격 가능성이 높은 순으로 보여드려요',
            href: PASS_RATE_HREF,
          },
        ],
      },
      {
        title: '팀원 추천',
        items: [
          {
            label: '나와 맞는 팀원',
            description: '내 프로필을 기준으로 찾아드려요',
            href: '/people/match',
          },
          {
            label: '조건으로 추천받기',
            description: '포지션·스킬·지역을 골라보세요',
            href: '/people/recommend',
          },
        ],
      },
      {
        title: '추천 정확도 높이기',
        items: [
          {
            label: '관심분야 설정',
            description: '관심 있는 챌린지 분야를 선택해요',
            href: '/my/interests',
          },
          {
            label: '프로필 편집',
            description: '내 정보를 채우고 더 잘 맞는 추천을 받아요',
            href: '/my/profile-edit',
          },
        ],
      },
    ],
  },
  {
    key: 'explore',
    label: '공모전 탐색',
    groups: [
      {
        title: '분야',
        columns: 2,
        items: CHALLENGE_THEMES.map(({ slug, label }) => ({ label, href: themeHref(slug) })),
      },
      {
        title: '대상',
        items: toItems(
          ['초등학생', '중학생', '고등학생', '대학생', '대학원생', '일반인', '제한없음'],
          '/explore',
          'target',
        ),
      },
      {
        title: '주최기관',
        items: toItems(
          [
            '중앙정부/기관',
            '지방자치단체',
            '대기업',
            '중소/벤처기업',
            '외국계기업',
            '학교/재단/협회',
            '학회/비영리단체',
          ],
          '/explore',
          'organizer',
        ),
      },
      {
        title: '모아보기',
        items: [
          { label: '마감임박', href: '/explore?sort=deadline' },
          { label: '최신', href: '/explore?sort=latest' },
          { label: '인기', href: '/explore?sort=popular' },
          { label: '합격확률', href: PASS_RATE_HREF },
        ],
      },
    ],
  },
  {
    key: 'teams',
    label: '팀 탐색',
    groups: [
      { title: '필요역할', columns: 2, items: toItems(roles, '/teams', 'role') },
      { title: '지역', items: toItems(regions, '/teams', 'region') },
      {
        title: '바로가기',
        items: [
          { label: '전체 팀 보기', href: '/teams' },
          { label: '팀 만들기', href: '/teams/new' },
          { label: '내 팀', href: '/my/teams' },
        ],
      },
    ],
  },
  {
    key: 'people',
    label: '팀원 찾기',
    groups: [
      { title: '포지션', columns: 2, items: toItems(roles, '/people', 'position') },
      {
        title: '스킬',
        columns: 2,
        items: toItems(
          [
            'PowerPoint',
            'Excel',
            '한글(HWP)',
            'Notion',
            'Canva',
            'ChatGPT',
            'Photoshop',
            'Illustrator',
            'Premiere Pro',
            'CapCut',
            'Figma',
            'Google Analytics',
            'Python',
            'React',
          ],
          '/people',
          'stack',
        ),
      },
      { title: '지역', items: toItems(regions, '/people', 'region') },
    ],
  },
  // 링크 그룹 대신 최근 본 공모전 카드를 보여 준다(RecentViewedMenuPanel).
  { key: 'recent', label: '최근 본 공모전', groups: [] },
];

// 헤더 콘텐츠와 같은 너비로, 헤더 하단 선에 바로 붙인다.
const Positioner = styled.div({
  position: 'absolute',
  top: '100%',
  left: 'max(24px, calc((100% - 1200px) / 2))',
  width: 'min(1200px, calc(100% - 48px))',
  zIndex: 30,
});
const Panel = styled.div({
  display: 'flex',
  gap: 10,
  minHeight: 363,
  padding: 20,
  boxSizing: 'border-box',
  borderRadius: 32,
  background: `color-mix(in srgb, ${c.white} 95%, transparent)`,
  backdropFilter: 'blur(27px)',
  boxShadow: s.card,
});
const TabList = styled.div({
  display: 'flex',
  flexDirection: 'column',
  flexShrink: 0,
  gap: 8,
  minWidth: 90,
});
const Tab = styled.button({
  display: 'flex',
  alignItems: 'center',
  gap: 4,
  height: 34,
  padding: '8px 10px',
  border: 0,
  borderRadius: 6,
  background: 'transparent',
  ...textStyle.bodyStrong,
  whiteSpace: 'nowrap',
  transition: 'background 0.15s ease, color 0.15s ease',
  // 전역 button 규칙(color: inherit)보다 우선하도록 클래스에 직접 건다.
  '&&': { color: c.gray700 },
  '&&[aria-selected=true]': { color: c.primary, background: c.gray50 },
});
// Figma 1842:9479 그라데이션 선 색.
const Divider = styled.div({
  flexShrink: 0,
  width: 2,
  borderRadius: 1,
  background: 'linear-gradient(#dbf2fe 2%, #83beff 48%, #7fd2ff)',
});
const Groups = styled.div({
  display: 'flex',
  flexWrap: 'wrap',
  flex: 1,
  gap: 16,
  minWidth: 0,
  paddingLeft: 10,
  alignContent: 'flex-start',
});
const TabPanel = styled.div({ display: 'flex', flex: 1, minWidth: 0 });
const Group = styled.section<{ columns: number }>(({ columns }) => ({
  flex: `${columns} 1 0`,
  minWidth: columns * 130 + (columns - 1) * 16,
  '& h2': {
    ...textStyle.subtitle,
    lineHeight: 'normal',
    margin: 0,
    padding: '8px 10px',
    color: c.gray500,
  },
}));
const List = styled.ul<{ columns: number; rows: number }>(({ columns, rows }) => ({
  display: 'grid',
  gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
  gridTemplateRows: `repeat(${rows}, auto)`,
  gridAutoFlow: 'column',
  columnGap: 16,
  margin: '4px 0 0',
  padding: 0,
  listStyle: 'none',
  '& a': {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    padding: '8px 10px',
    borderRadius: 6,
    ...textStyle.bodySmall,
    color: c.gray900,
    transition: 'background 0.15s ease',
  },
  '& a:hover': { background: c.gray100 },
  '& strong': textStyle.bodyStrong,
  '& small': { ...textStyle.caption, color: c.gray500 },
}));

/** 데스크톱 헤더 메뉴에 호버·포커스하면 펼쳐지는 탭 메뉴. */
export function MegaMenu({
  tab,
  onTabChange,
  onNavigate,
}: {
  tab: MegaMenuTab;
  onTabChange: (tab: MegaMenuTab) => void;
  onNavigate: () => void;
}) {
  const id = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const active = TABS.find((x) => x.key === tab)!;
  const moveFocus = (e: KeyboardEvent, index: number) => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    tabRefs.current[(index + step + TABS.length) % TABS.length]?.focus();
  };
  return (
    <Positioner>
      <Panel>
        <TabList role="tablist" aria-label="전체 메뉴" aria-orientation="vertical">
          {TABS.map(({ key, label }, index) => (
            <Tab
              key={key}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              id={`${id}-${key}`}
              aria-selected={key === tab}
              aria-controls={`${id}-panel`}
              tabIndex={key === tab ? 0 : -1}
              onMouseEnter={() => onTabChange(key)}
              onFocus={() => onTabChange(key)}
              onClick={() => onTabChange(key)}
              onKeyDown={(e) => moveFocus(e, index)}
            >
              {key === 'ai' && (
                <Image src="/assets/icons/ai-orb.svg" alt="" width={15} height={15} />
              )}
              {label}
            </Tab>
          ))}
        </TabList>
        <Divider aria-hidden />
        {tab === 'recent' ? (
          <TabPanel role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`}>
            <RecentViewedMenuPanel onNavigate={onNavigate} />
          </TabPanel>
        ) : (
          <Groups role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`}>
            {active.groups.map(({ title, columns = 1, items }) => (
              <Group key={title} columns={columns}>
                <h2>{title}</h2>
                <List columns={columns} rows={Math.ceil(items.length / columns)}>
                  {items.map(({ label, href, description }) => (
                    <li key={label}>
                      <Link href={href} onClick={onNavigate}>
                        {description ? (
                          <>
                            <strong>{label}</strong>
                            <small>{description}</small>
                          </>
                        ) : (
                          label
                        )}
                      </Link>
                    </li>
                  ))}
                </List>
              </Group>
            ))}
          </Groups>
        )}
      </Panel>
    </Positioner>
  );
}
