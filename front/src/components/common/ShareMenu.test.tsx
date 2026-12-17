import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const toast = { success: vi.fn(), error: vi.fn() };
vi.mock('@/components/common/Toast', () => ({ useToast: () => toast }));

const sdkScripts = () =>
  document.head.querySelectorAll<HTMLScriptElement>('script[src*="kakao_js_sdk"]');

// SDK 로더는 모듈에 캐시되므로 테스트마다 새로 불러온다.
async function openDialog(props: { imageUrl?: string } = {}) {
  const { ShareMenu } = await import('./ShareMenu');
  render(
    <ShareMenu
      title="AI 공모전"
      renderTrigger={(open) => <button onClick={open}>공유</button>}
      {...props}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: '공유' }));
}

function stubSdk() {
  const sendDefault = vi.fn();
  const init = vi.fn();
  window.Kakao = { init, isInitialized: () => false, Share: { sendDefault } };
  return { sendDefault, init };
}

describe('ShareMenu 카카오톡 공유', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubEnv('NEXT_PUBLIC_KAKAO_JS_KEY', 'js-key');
  });
  afterEach(() => {
    cleanup();
    sdkScripts().forEach((script) => script.remove());
    delete window.Kakao;
    vi.unstubAllEnvs();
  });

  it('키가 없으면 카카오톡 버튼을 숨기고 SDK를 받지 않는다', async () => {
    vi.stubEnv('NEXT_PUBLIC_KAKAO_JS_KEY', '');
    await openDialog();
    expect(screen.getByRole('button', { name: '링크 복사' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '카카오톡' })).toBeNull();
    expect(sdkScripts()).toHaveLength(0);
  });

  it('제목·포스터·현재 주소를 담은 카드로 공유하고 다이얼로그를 닫는다', async () => {
    const { sendDefault, init } = stubSdk();
    await openDialog({ imageUrl: 'https://cdn.example.com/poster.png' });
    fireEvent.load(sdkScripts()[0]!);
    fireEvent.click(screen.getByRole('button', { name: '카카오톡' }));

    await waitFor(() => expect(sendDefault).toHaveBeenCalledOnce());
    expect(init).toHaveBeenCalledWith('js-key');
    const link = { webUrl: window.location.href, mobileWebUrl: window.location.href };
    expect(sendDefault).toHaveBeenCalledWith({
      objectType: 'feed',
      content: { title: 'AI 공모전', imageUrl: 'https://cdn.example.com/poster.png', link },
      buttons: [{ title: '자세히 보기', link }],
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('이미지가 없으면 사이트 기본 공유 이미지를 절대 주소로 보낸다', async () => {
    const { sendDefault } = stubSdk();
    await openDialog();
    fireEvent.load(sdkScripts()[0]!);
    fireEvent.click(screen.getByRole('button', { name: '카카오톡' }));
    await waitFor(() => expect(sendDefault).toHaveBeenCalledOnce());
    expect(sendDefault.mock.calls[0]![0].content.imageUrl).toBe(
      `${window.location.origin}/assets/og-image.png`,
    );
  });

  it('SDK를 못 받으면 안내하고, 다시 누르면 재시도한다', async () => {
    await openDialog();
    const button = screen.getByRole('button', { name: '카카오톡' });
    fireEvent.click(button);
    fireEvent.error(sdkScripts()[0]!);
    await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    expect(sdkScripts()).toHaveLength(0);

    const { sendDefault } = stubSdk();
    fireEvent.click(button);
    fireEvent.load(sdkScripts()[0]!);
    await waitFor(() => expect(sendDefault).toHaveBeenCalledOnce());
  });
});
