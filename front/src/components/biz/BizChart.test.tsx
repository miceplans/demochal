import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BizChart, niceMax } from './BizChart';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('niceMax', () => {
  it('최댓값보다 크거나 같은 깔끔한 눈금 상한을 고른다', () => {
    expect(niceMax(49)).toBe(60);
    expect(niceMax(44_000)).toBe(60_000);
    expect(niceMax(3)).toBe(4);
    expect(niceMax(0)).toBe(4);
  });
});

describe('BizChart', () => {
  it('점이 3개 이하면 그래프 대신 숫자를 보여준다', () => {
    render(
      <BizChart
        ariaLabel="월별"
        labels={['10월', '12월']}
        series={[{ label: '노출', kind: 'line', values: [44_000, 7_000] }]}
      />,
    );
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('44,000')).toBeTruthy();
  });

  it('마우스를 올리면 해당 지점의 값을 보여준다', () => {
    render(
      <BizChart
        ariaLabel="일별"
        labels={['1', '2', '3', '4']}
        series={[{ label: '조회수', kind: 'bar', values: [1, 2, 3, 49] }]}
      />,
    );
    expect(screen.getByRole('img', { name: '일별' })).toBeTruthy();
    fireEvent.mouseEnter(screen.getAllByTestId('chart-hit')[3]!);
    expect(screen.getByRole('status').textContent).toContain('조회수 49');
  });

  it('실제 폭으로 그려 글자가 확대되지 않는다', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private callback: (entries: unknown[]) => void) {}
        observe() {
          this.callback([{ contentRect: { width: 1080 } }]);
        }
        disconnect() {}
      },
    );
    render(
      <BizChart
        ariaLabel="일별"
        labels={['1', '2', '3', '4']}
        series={[{ label: '조회수', kind: 'bar', values: [1, 2, 3, 4] }]}
        height={240}
      />,
    );
    expect(screen.getByRole('img').getAttribute('viewBox')).toBe('0 0 1080 240');
  });

  it('데이터가 모두 0이면 빈 상태 문구를 보여준다', () => {
    render(
      <BizChart
        ariaLabel="빈"
        labels={['1', '2', '3', '4']}
        series={[{ label: '조회수', kind: 'bar', values: [0, 0, 0, 0] }]}
        emptyText="없어요"
      />,
    );
    expect(screen.getByText('없어요')).toBeTruthy();
  });
});
