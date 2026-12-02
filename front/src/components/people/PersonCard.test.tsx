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

  it('이미 내 팀에 지원·초대된 사람은 스카우트 버튼이 비활성화된다', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <PersonCard person={person({ connectedToMyTeam: true })} onSelect={onSelect} />,
    );
    const button = scoutButton(container);
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(onSelect).not.toHaveBeenCalled();
  });
});
