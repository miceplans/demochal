import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PersonCard } from './PersonCard';
import type { PersonCardModel } from './person';

const person = (overrides: Partial<PersonCardModel> = {}): PersonCardModel => ({
  id: 'u1',
  name: '지원한사람',
  profileImageUrl: null,
  position: null,
  region: null,
  stacks: [],
  hasGithub: false,
  hasPortfolio: false,
  hasAwards: false,
  ...overrides,
});

// 하단 액션은 hover 때만 보이는 영역이라 접근성 트리 대신 버튼을 직접 찾는다.
function scoutButton(container: HTMLElement) {
  const button = container.querySelector<HTMLButtonElement>('[data-card-actions] button');
  if (!button) throw new Error('스카우트 버튼이 없습니다');
  return button;
}

afterEach(cleanup);

describe('PersonCard 스카우트 버튼', () => {
  it('저장된 뱃지를 표시하고 기존 인증 뱃지와 중복하지 않는다', () => {
    const { getByAltText, getAllByText } = render(
      <PersonCard
        person={person({ hasGithub: true, badges: ['자격증', '깃허브 인증'] })}
        onSelect={vi.fn()}
      />,
    );

    // 자격증 뱃지는 텍스트 태그 대신 메달 이미지로 표시된다(#1287).
    expect(getByAltText('자격증').getAttribute('src')).toBe('/assets/badges/license.webp');
    expect(getAllByText('깃허브 인증')).toHaveLength(1);
  });

  it('메달 이미지가 있는 수상 뱃지는 글자 대신 이미지로 표시한다', () => {
    const { getByAltText, queryByText } = render(
      <PersonCard person={person({ badges: ['최우수상'] })} onSelect={vi.fn()} />,
    );

    expect(getByAltText('최우수상').getAttribute('src')).toBe('/assets/badges/top-excellence.webp');
    expect(queryByText('최우수상')).toBeNull();
  });

  it('내 팀과 연결되지 않은 사람은 스카우트할 수 있다', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <PersonCard person={person({ connectedToMyTeam: false })} onSelect={onSelect} />,
    );
    const button = scoutButton(container);
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  // 같은 팀 중복 제안은 스카우트 모달에서 팀 단위로 막고, 카드는 다른 팀 제안을 위해 창을 연다.
  it('이미 내 팀에 지원·초대된 사람도 스카우트 창은 열 수 있다', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <PersonCard person={person({ connectedToMyTeam: true })} onSelect={onSelect} />,
    );
    const button = scoutButton(container);
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});
