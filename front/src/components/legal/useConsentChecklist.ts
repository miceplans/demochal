'use client';

import { useCallback, useState } from 'react';

/**
 * 가입 동의 체크리스트 — 약관 전문을 끝까지 읽고 `동의합니다`를 눌러야만 체크된다.
 * - 아직 읽지 않은 항목의 체크박스를 누르면 체크 대신 전문 팝업(`openKey`)을 연다.
 * - 한 번 읽은(또는 이미 동의 상태로 복원된) 항목은 체크박스로 바로 켜고 끌 수 있다.
 * 동의 상태(agreed)는 호출부가 소유한다(기관 가입은 초안 저장 대상이라서).
 */
export function useConsentChecklist<K extends string>(
  agreed: readonly K[],
  setAgreed: (update: (prev: K[]) => K[]) => void,
) {
  const [read, setRead] = useState<ReadonlySet<K>>(() => new Set());
  const [openKey, setOpenKey] = useState<K | null>(null);
  const isRead = (key: K) => read.has(key) || agreed.includes(key);

  const toggle = (key: K) => {
    if (agreed.includes(key)) setAgreed((prev) => prev.filter((k) => k !== key));
    else if (isRead(key)) setAgreed((prev) => [...prev, key]);
    else setOpenKey(key);
  };
  const view = (key: K) => setOpenKey(key);
  const close = useCallback(() => setOpenKey(null), []);
  const agreeOpen = () => {
    if (openKey === null) return;
    const key = openKey;
    setRead((prev) => new Set(prev).add(key));
    setAgreed((prev) => (prev.includes(key) ? prev : [...prev, key]));
    setOpenKey(null);
  };

  return { openKey, toggle, view, close, agreeOpen };
}
