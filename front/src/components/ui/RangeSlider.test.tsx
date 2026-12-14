import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RangeSlider } from './RangeSlider';

const zIndexOf = (label: string) => Number(screen.getByLabelText(label).style.zIndex);

function renderSlider(value: [number, number], onChange = vi.fn()) {
  render(<RangeSlider min={0} max={100} step={10} value={value} onChange={onChange} />);
  return onChange;
}

describe('RangeSlider', () => {
  afterEach(cleanup);

  it('두 썸이 최댓값에서 겹치면 최솟값 썸을 위로 올려 왼쪽으로 움직일 수 있다', () => {
    const onChange = renderSlider([100, 100]);
    expect(zIndexOf('최솟값')).toBeGreaterThan(zIndexOf('최댓값'));

    fireEvent.change(screen.getByLabelText('최솟값'), { target: { value: '50' } });
    expect(onChange).toHaveBeenCalledWith([50, 100]);
  });

  it('두 썸이 최솟값에서 겹치면 최댓값 썸이 위에 있다', () => {
    renderSlider([0, 0]);
    expect(zIndexOf('최댓값')).toBeGreaterThan(zIndexOf('최솟값'));
  });

  it('중간에서 겹치면 마지막으로 잡은 썸이 위에 있다', () => {
    renderSlider([50, 50]);
    expect(zIndexOf('최댓값')).toBeGreaterThan(zIndexOf('최솟값'));

    fireEvent.pointerDown(screen.getByLabelText('최솟값'));
    expect(zIndexOf('최솟값')).toBeGreaterThan(zIndexOf('최댓값'));
  });

  it('겹치지 않으면 최댓값 썸이 위에 있다', () => {
    renderSlider([20, 80]);
    expect(zIndexOf('최댓값')).toBeGreaterThan(zIndexOf('최솟값'));
  });
});
