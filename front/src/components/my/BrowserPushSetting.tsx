'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { generated } from '@semochal/api-client';
import { Toggle } from '@/components/common/Primitives';
import { useToast } from '@/components/common/Toast';
import {
  getCurrentPushSubscription,
  isPushSupported,
  subscribeToPush,
  unsubscribeFromPush,
} from '@/lib/web-push';

/**
 * 알림 설정의 '브라우저 푸시 알림' 행. 서버에 VAPID 키가 없거나 브라우저가 지원하지 않으면
 * 행 자체를 숨긴다. 구독 여부는 이 브라우저의 PushSubscription을 기준으로 본다.
 */
export function BrowserPushSetting({
  renderRow,
}: {
  renderRow: (toggle: React.ReactNode) => React.ReactNode;
}) {
  const toast = useToast();
  const configQuery = generated.useGetPushConfig();
  const config = configQuery.data?.status === 200 ? configQuery.data.data : undefined;
  // 서버 렌더에서는 미지원으로 보고, 클라이언트에서만 브라우저 API를 확인한다(하이드레이션 불일치 방지).
  const supported = useSyncExternalStore(subscribeNoop, isPushSupported, () => false);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supported) return;
    let active = true;
    void getCurrentPushSubscription().then((subscription) => {
      if (active) setSubscribed(Boolean(subscription));
    });
    return () => {
      active = false;
    };
  }, [supported]);

  if (!supported || !config?.enabled || !config.publicKey) return null;
  const publicKey = config.publicKey;

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (subscribed) {
        await unsubscribeFromPush();
        setSubscribed(false);
      } else if (await subscribeToPush(publicKey)) {
        setSubscribed(true);
      } else {
        toast.error('알림 권한이 필요해요', '브라우저 설정에서 세모챌 알림을 허용해주세요');
      }
    } catch {
      toast.error('푸시 알림을 설정하지 못했어요', '잠시 후 다시 시도해주세요');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>{renderRow(<Toggle label="브라우저 푸시 알림" checked={subscribed} onChange={toggle} />)}</>
  );
}

const subscribeNoop = () => () => {};
