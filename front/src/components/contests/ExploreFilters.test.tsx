import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RangeNumberInputs } from './ExploreFilters';

function renderInputs(value: [number, number], onChange = vi.fn()) {
  render(
    <RangeNumberInputs
      min={0}
      max={10_000}
      value={value}
      onChange={onChange}
      unit="만원"
      minAriaLabel="최소"
      maxAriaLabel="최대"
    />,
  );
  return onChange;
}

function type(label: string, text: string) {
  const input = screen.getByLabelText(label);
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: text } });
  fireEvent.blur(input);
}

describe('RangeNumberInputs', () => {
  afterEach(cleanup);

  it('직접 입력한 값을 포커스를 잃을 때 확정한다', () => {
    const onChange = renderInputs([0, 10_000]);
    type('최소', '300');
    expect(onChange).toHaveBeenCalledWith([300, 10_000]);
  });

  it('범위를 벗어나거나 최솟값을 넘는 값은 끝값으로 맞춘다', () => {
    const onChange = renderInputs([500, 3_000]);
    type('최대', '99999');
    expect(onChange).toHaveBeenLastCalledWith([500, 10_000]);
    type('최대', '100');
    expect(onChange).toHaveBeenLastCalledWith([500, 500]);
  });

  it('비우면 제한 없음으로 되돌리고, 숫자가 아닌 문자는 무시한다', () => {
    const onChange = renderInputs([500, 3_000]);
    type('최소', '');
    expect(onChange).toHaveBeenLastCalledWith([0, 3_000]);
    type('최대', '1,2a00');
    expect(onChange).toHaveBeenLastCalledWith([500, 1_200]);
  });

  it('입력 중에는 onChange를 부르지 않는다', () => {
    const onChange = renderInputs([0, 10_000]);
    const input = screen.getByLabelText('최소');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '12' } });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByLabelText<HTMLInputElement>('최대').value).toBe('10,000');
  });
});
