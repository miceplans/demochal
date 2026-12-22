import { useState, useSyncExternalStore } from 'react';
import { readFormDraft, writeFormDraft } from '@/lib/form-draft';

type Mailbox = 'support' | 'promotion' | 'noreply';
type EmailStatus = 'open' | 'pending' | 'resolved';
type EmailStatusRecord = { id?: string; status?: string };

type EmailMessage = {
  id?: string;
  direction?: string;
  fromAddress?: string;
  toAddresses?: string[];
  messageId?: string;
  textBody?: string | null;
  htmlBody?: string | null;
  sentAt?: string | null;
  receivedAt?: string | null;
  references?: string[];
  attachments?: { filename?: string | null; contentType?: string; sizeBytes?: number | null }[];
};
type EmailThreadDetail = {
  id?: string;
  subject?: string | null;
  customerEmail?: string;
  status?: string;
  mailbox?: string;
  messages?: EmailMessage[];
};

export function updateCachedEmailStatus<T>(
  cached: T | undefined,
  id: string,
  status: EmailStatus,
): T | undefined {
  if (!cached || typeof cached !== 'object') return cached;
  const response = cached as { status?: unknown; data?: unknown };
  if (response.status !== 200) return cached;
  if (Array.isArray(response.data)) {
    return {
      ...response,
      data: response.data.map((row) => {
        if (!row || typeof row !== 'object' || (row as EmailStatusRecord).id !== id) return row;
        return { ...row, status };
      }),
    } as T;
  }
  if (
    response.data &&
    typeof response.data === 'object' &&
    (response.data as EmailStatusRecord).id === id
  ) {
    return { ...response, data: { ...response.data, status } } as T;
  }
  return cached;
}

const READ_KEY = 'admin-emails-read';

/** 스레드를 연 시각을 브라우저에 기록해 읽음 여부를 판단한다(관리자 개인 편의, 서버 저장 없음). */
function readReadMap(): Record<string, number> {
  try {
    return JSON.parse(window.localStorage.getItem(READ_KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}
function markThreadRead(id: string) {
  try {
    window.localStorage.setItem(READ_KEY, JSON.stringify({ ...readReadMap(), [id]: Date.now() }));
  } catch {
    // 저장소를 쓸 수 없으면 읽음 표시만 생략한다.
  }
}

function formatTime(value?: string) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('ko-KR', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function replySubject(subject?: string | null) {
  return subject?.startsWith('Re:') ? subject : `Re: ${subject ?? '(제목 없음)'}`;
}

type PromotionView = 'replies' | 'sent';

const isText = (value: unknown): value is string => typeof value === 'string';
const isMailbox = (value: unknown): value is Mailbox =>
  value === 'support' || value === 'promotion' || value === 'noreply';
const isPromotionView = (value: unknown): value is PromotionView =>
  value === 'replies' || value === 'sent';
const isEmailStatusFilter = (value: unknown): value is '' | EmailStatus =>
  value === '' || value === 'open' || value === 'pending' || value === 'resolved';

// 검색어에 고객 이메일이 들어갈 수 있어 주소(URL)가 아닌 sessionStorage에 둔다. 로그아웃 시 폼 초안과 함께 지워진다.
const VIEW_KEY = 'admin-emails-view:';
const noSubscribe = () => () => {};

/** 메일함에서 보던 상태(탭·필터·검색어). 다른 화면에 다녀와도 같은 브라우저 탭에서는 이어진다. */
function useMailViewState<T extends string>(
  field: string,
  isValid: (value: unknown) => value is T,
  fallback: T,
): [T, (value: T) => void] {
  const [current, setCurrent] = useState<T>();
  const stored = useSyncExternalStore(
    noSubscribe,
    () => readFormDraft(VIEW_KEY + field, isValid, { storage: 'session' }) ?? fallback,
    () => fallback,
  );
  return [
    current ?? stored,
    (value) => {
      setCurrent(value);
      writeFormDraft(VIEW_KEY + field, value, { storage: 'session' });
    },
  ];
}

/** 메일 보기에서 목록으로 돌아갈 때 그 메일이 있는 메일함을 연다. */
function writeMailbox(mailbox: Mailbox) {
  writeFormDraft(`${VIEW_KEY}mailbox`, mailbox, { storage: 'session' });
}

export type { EmailMessage, EmailStatus, EmailThreadDetail, Mailbox };
export {
  formatTime,
  isEmailStatusFilter,
  isMailbox,
  isPromotionView,
  isText,
  markThreadRead,
  readReadMap,
  replySubject,
  useMailViewState,
  writeMailbox,
};
