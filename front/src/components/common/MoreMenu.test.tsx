import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MoreMenu } from './MoreMenu';

describe('MoreMenu', () => {
  afterEach(cleanup);

  it('세로 점 버튼을 누르기 전에는 공유·신고가 보이지 않는다', () => {
    render(<MoreMenu onShare={vi.fn()} reportHref="/reports/new" />);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('펼치면 공유·신고가 보이고, 공유를 누르면 공유 다이얼로그를 열고 메뉴를 닫는다', () => {
    const onShare = vi.fn();
    render(<MoreMenu onShare={onShare} reportHref="/reports/new?targetId=c-1" />);
    fireEvent.click(screen.getByRole('button', { name: '더보기' }));
    expect(screen.getByRole('menuitem', { name: '신고' }).getAttribute('href')).toBe(
      '/reports/new?targetId=c-1',
    );
    fireEvent.click(screen.getByRole('menuitem', { name: '공유' }));
    expect(onShare).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('삭제는 onDelete가 있을 때만 보이고, 누르면 호출한 뒤 메뉴를 닫는다', () => {
    const onDelete = vi.fn();
    const { rerender } = render(<MoreMenu onShare={vi.fn()} reportHref="/reports/new" />);
    fireEvent.click(screen.getByRole('button', { name: '더보기' }));
    expect(screen.queryByRole('menuitem', { name: '삭제' })).toBeNull();
    rerender(<MoreMenu onShare={vi.fn()} reportHref="/reports/new" onDelete={onDelete} />);
    fireEvent.click(screen.getByRole('menuitem', { name: '삭제' }));
    expect(onDelete).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('바깥을 누르거나 Escape를 누르면 닫힌다', () => {
    render(<MoreMenu onShare={vi.fn()} reportHref="/reports/new" />);
    const trigger = screen.getByRole('button', { name: '더보기' });
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(trigger);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
