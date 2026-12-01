'use client';

import { generated } from '@semochal/api-client';

// 서비스 워커는 같은 오리진 루트(scope '/')에서만 페이지 전체 알림을 받을 수 있다.
const SERVICE_WORKER_URL = '/push-sw.js';

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

// VAPID 공개키(base64url) → applicationServerKey용 바이트.
function urlBase64ToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (existing) return existing;
  await navigator.serviceWorker.register(SERVICE_WORKER_URL, { scope: '/' });
  return navigator.serviceWorker.ready;
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const existing = await navigator.serviceWorker.getRegistration('/');
  return existing ? existing.pushManager.getSubscription() : null;
}

/** 알림 권한을 요청하고 이 브라우저를 구독해 서버에 저장한다. 거부되면 false. */
export async function subscribeToPush(publicKey: string): Promise<boolean> {
  if (!isPushSupported()) return false;
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return false;
  const reg = await registration();
  const subscription =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }));
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) return false;
  await generated.savePushSubscription({
    endpoint: json.endpoint,
    keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
  });
  return true;
}

/**
 * 이 브라우저의 구독을 서버와 브라우저 양쪽에서 해지한다. 로그아웃 때도 호출해 공용 기기가
 * 이전 계정의 알림을 계속 받지 않게 한다. 서버 호출이 실패해도 브라우저 구독은 끊는다.
 */
export async function unsubscribeFromPush(): Promise<void> {
  const subscription = await getCurrentPushSubscription();
  if (!subscription) return;
  try {
    await generated.deletePushSubscription({ endpoint: subscription.endpoint });
  } catch {
    // 세션 만료 등 — 브라우저 구독만 끊어도 서버 행은 다음 발송 때 410으로 정리된다.
  } finally {
    await subscription.unsubscribe();
  }
}
