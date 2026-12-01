import { ThemeProvider } from '@emotion/react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { theme } from '@/styles/theme';
import { BrowserPushSetting } from './BrowserPushSetting';

const mocks = vi.hoisted(() => ({
  config: { enabled: true, publicKey: 'BPub' } as { enabled: boolean; publicKey: string | null },
  supported: true,
  current: null as unknown,
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  error: vi.fn(),
}));

vi.mock('@semochal/api-client', () => ({
  generated: { useGetPushConfig: () => ({ data: { status: 200, data: mocks.config } }) },
}));
vi.mock('@/lib/web-push', () => ({
  isPushSupported: () => mocks.supported,
  getCurrentPushSubscription: () => Promise.resolve(mocks.current),
  subscribeToPush: mocks.subscribe,
  unsubscribeFromPush: mocks.unsubscribe,
}));
vi.mock('@/components/common/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: mocks.error }),
}));

const renderSetting = () =>
  render(
    <ThemeProvider theme={theme}>
      <BrowserPushSetting renderRow={(toggle) => <div data-testid="row">{toggle}</div>} />
    </ThemeProvider>,
  );

describe('BrowserPushSetting', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    mocks.config = { enabled: true, publicKey: 'BPub' };
    mocks.supported = true;
    mocks.current = null;
  });

  it('서버에서 푸시가 꺼져 있으면 행을 숨긴다', () => {
    mocks.config = { enabled: false, publicKey: null };
    renderSetting();
    expect(screen.queryByTestId('row')).toBeNull();
  });

  it('브라우저가 지원하지 않으면 행을 숨긴다', () => {
    mocks.supported = false;
    renderSetting();
    expect(screen.queryByTestId('row')).toBeNull();
  });

  it('토글을 켜면 공개키로 구독하고, 권한이 거부되면 안내한다', async () => {
    mocks.subscribe.mockResolvedValueOnce(false);
    renderSetting();
    const toggle = await screen.findByRole('switch', { name: '브라우저 푸시 알림' });

    fireEvent.click(toggle);

    await waitFor(() => expect(mocks.subscribe).toHaveBeenCalledWith('BPub'));
    await waitFor(() =>
      expect(mocks.error).toHaveBeenCalledWith(
        '알림 권한이 필요해요',
        '브라우저 설정에서 세모챌 알림을 허용해주세요',
      ),
    );
  });

  it('이미 구독한 브라우저에서 끄면 구독을 해지한다', async () => {
    mocks.current = { endpoint: 'https://fcm.googleapis.com/x' };
    mocks.unsubscribe.mockResolvedValue(undefined);
    renderSetting();
    const toggle = await screen.findByRole('switch', { name: '브라우저 푸시 알림' });
    await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('true'));

    fireEvent.click(toggle);

    await waitFor(() => expect(mocks.unsubscribe).toHaveBeenCalled());
  });
});
