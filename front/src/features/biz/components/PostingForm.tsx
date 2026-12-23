'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import styled from '@emotion/styled';
import { useToast } from '@/components/common/Toast';
import { normalizeTopic } from '@/lib/topics';
import { adError } from '@/lib/api-error';
import { useFileUpload } from '@/lib/upload';
import { clearFormDraft, readFormDraftEntry, useFormDraftSaver } from '@/lib/form-draft';
import { Dropdown, type DropdownOption } from '@/components/ui/Dropdown';
import { FileUploader } from '@/components/ui/FileUploader';
import { ImageCropModal } from '@/components/ui/ImageCropModal';
import { isRichHtml, sanitizeRichHtml } from '@/lib/rich-text';
import { AD_IMAGE_PRESETS, compressToWebP, formatBytes } from '@/lib/image-compression';
import { cropErrorMessage, readImage, type CropImage } from '@/lib/image-crop';
import { recommendPosterCropPosition, type Position } from '@/lib/poster-ocr';
import { colors as c, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { categories, challengeTargets, organizerTypes } from '@/data/user-design';
import { richContentStyles } from '@/components/common/RichDescription';
import { PostingPreviewModal, type PostingPreview } from './PostingPreviewModal';
import { PostingDraftRestoreModal } from './PostingDraftRestoreModal';
import {
  ATTACHMENT_ACCEPT,
  attachmentContentType,
  escapeHtml,
  isHttpUrl,
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_BYTES,
  MAX_POSTER_BYTES,
  normalizeFontTags,
  POSTER_THUMBNAIL_ASPECT,
  POSTER_TYPES,
  TITLE_MAX_LENGTH,
} from './BizPostingFormPage.logic';
import type {
  Attachment,
  FeePaymentMethod,
  PostingInput,
  PostingValues,
} from './BizPostingFormPage.logic';
import {
  AlignGlyph,
  ColorPalette,
  DatePickerField,
  EDITOR_COMMANDS,
  FONT_FAMILIES,
  FONT_SIZES,
  HIGHLIGHT_COLORS,
  ICON,
  keepEditorFocus,
  LinkTool,
  PARAGRAPH_STYLES,
  sameCommandSet,
  STATEFUL_COMMAND_KEYS,
  STYLE_COMMANDS,
  TEXT_COLORS,
  Tip,
  ToolBtn,
} from './BizPostingEditor';
import type { EditorCommand, ParagraphStyle } from './BizPostingEditor';

const topicChips: string[] = [
  ['#비즈니스/스타트업', '#경제/금융/투자', '#과학/IT/AI', '#마케팅/PR'],
  ['#사회/역사', '#인문/심리', '#문화/예술/디자인', '#게임', '#여행/레저', '#세미나', '#인턴십'],
  ['#운동/건강/웰빙', '#자연/환경', '#가족/육아', '#동식물/반려동물', '#음식/음료'],
  ['#영화/드라마/미디어', '#패션/뷰티', '#자기계발/학습/독서', '#DIY/공예', '#종교', '#기타'],
  ['서포터즈/대회활동', '공모전 아이디어', '행사/전시/이벤트', '해외/국제', '강연/강의'],
].flat();
const categoryDropdownOptions: DropdownOption[] = categories.map((x) => ({ value: x, label: x }));
const organizerTypeOptions: DropdownOption[] = organizerTypes.map((x) => ({ value: x, label: x }));

// 폼 초안에 저장하는 모양 — File/blob URL은 저장할 수 없어 포스터는 파일 id와 서버 URL만 담는다.
type PostingDraft = {
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  eventStartDate: string;
  eventEndDate: string;
  host: string;
  supervisor: string;
  sponsor: string;
  supporter: string;
  targetOther: string;
  attachments: Attachment[];
  category: string;
  targets: PostingInput['targets'];
  organizerType: PostingInput['organizerType'];
  prizeAmount: string;
  /** 참가비(원) — 이 필드가 생기기 전 초안에는 없을 수 있다. */
  price?: string;
  feePaymentMethod?: FeePaymentMethod;
  feeBankName?: string;
  feeAccountNumber?: string;
  feeAccountHolder?: string;
  feePaymentUrl?: string;
  poster: { posterFileId: string; thumbnailFileId: string; previewUrl?: string } | null;
  recruit: 'semo' | 'external';
  recruitUrl: string;
  summary: string;
  hashtags: string;
  topics: string[];
  inquiryContact: string;
  /** 홈페이지 링크 — 이 필드가 생기기 전 초안에는 없을 수 있다. */
  homepageUrl?: string;
  visibility: 'public' | 'private';
};

// 서버 challenges.price(integer) 상한.
const MAX_PRICE = 2_147_483_647;

const FEE_PAYMENT_METHODS = ['semochall', 'bank_transfer', 'external_link'] as const;
// 세모챌 결제는 없앴다 — 유료 공고는 계좌 입금 또는 자체 결제 링크로만 받는다.
type DirectFeeMethod = Exclude<FeePaymentMethod, 'semochall'>;
const directFeeMethod = (method: FeePaymentMethod | undefined): DirectFeeMethod =>
  method === 'external_link' ? 'external_link' : 'bank_transfer';
// 참가비 납부 정보 — 이 필드들이 생기기 전 초안에는 없을 수 있어 선택값으로 검사한다.
const FEE_DRAFT_STRING_FIELDS = [
  'feeBankName',
  'feeAccountNumber',
  'feeAccountHolder',
  'feePaymentUrl',
] as const;

const DRAFT_STRING_FIELDS = [
  'title',
  'description',
  'startDate',
  'endDate',
  'eventStartDate',
  'eventEndDate',
  'host',
  'supervisor',
  'sponsor',
  'supporter',
  'targetOther',
  'category',
  'prizeAmount',
  'recruitUrl',
  'summary',
  'hashtags',
  'inquiryContact',
] as const;

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

function isPostingDraft(value: unknown): value is PostingDraft {
  if (typeof value !== 'object' || value === null) return false;
  const draft = value as Record<string, unknown>;
  if (!DRAFT_STRING_FIELDS.every((field) => typeof draft[field] === 'string')) return false;
  if (!isStringArray(draft.targets) || !isStringArray(draft.topics)) return false;
  if (!(draft.organizerType === null || typeof draft.organizerType === 'string')) return false;
  if (!(draft.price === undefined || typeof draft.price === 'string')) return false;
  if (!(
    draft.feePaymentMethod === undefined ||
    (FEE_PAYMENT_METHODS as readonly unknown[]).includes(draft.feePaymentMethod)
  ))
    return false;
  if (
    !FEE_DRAFT_STRING_FIELDS.every(
      (field) => draft[field] === undefined || typeof draft[field] === 'string',
    )
  )
    return false;
  if (!(draft.homepageUrl === undefined || typeof draft.homepageUrl === 'string')) return false;
  if (draft.recruit !== 'semo' && draft.recruit !== 'external') return false;
  if (draft.visibility !== 'public' && draft.visibility !== 'private') return false;
  if (
    !Array.isArray(draft.attachments) ||
    !draft.attachments.every(
      (file) =>
        typeof file === 'object' &&
        file !== null &&
        typeof (file as Attachment).fileId === 'string' &&
        typeof (file as Attachment).name === 'string' &&
        typeof (file as Attachment).size === 'number',
    )
  )
    return false;
  if (draft.poster !== null) {
    if (typeof draft.poster !== 'object') return false;
    const poster = draft.poster as Record<string, unknown>;
    if (typeof poster.posterFileId !== 'string' || typeof poster.thumbnailFileId !== 'string')
      return false;
    if (!(poster.previewUrl === undefined || typeof poster.previewUrl === 'string')) return false;
  }
  return true;
}

/**
 * 손대지 않은 폼이 초안을 남기지 않도록, 서버에서 온 초기값을 초안과 같은 모양으로 만든다.
 * 키 순서는 현재 값을 모으는 객체 리터럴과 같아야 JSON 비교가 성립한다.
 */
function postingDraftBaseline(initial: PostingInput): PostingDraft {
  return {
    title: initial.title,
    description: initial.description,
    startDate: initial.startDate,
    endDate: initial.endDate,
    eventStartDate: initial.eventStartDate,
    eventEndDate: initial.eventEndDate,
    host: initial.host,
    supervisor: initial.supervisor,
    sponsor: initial.sponsor,
    supporter: initial.supporter,
    targetOther: initial.targetOther,
    attachments: initial.attachments,
    category: initial.category,
    targets: initial.targets,
    organizerType: initial.organizerType,
    prizeAmount: initial.prizeAmount,
    price: String(initial.price),
    feePaymentMethod: directFeeMethod(initial.feePaymentMethod),
    feeBankName: initial.feeBankName ?? '',
    feeAccountNumber: initial.feeAccountNumber ?? '',
    feeAccountHolder: initial.feeAccountHolder ?? '',
    feePaymentUrl: initial.feePaymentUrl ?? '',
    poster: null,
    recruit: initial.recruitMethod === 'external' ? 'external' : 'semo',
    recruitUrl: initial.recruitUrl ?? '',
    summary: initial.summary ?? '',
    hashtags: initial.hashtags ?? '',
    topics: initial.topics ?? [],
    inquiryContact: initial.inquiryContact ?? '',
    homepageUrl: initial.homepageUrl ?? '',
    visibility: initial.visibility ?? 'public',
  };
}

/** useFormDraftSaver를 조건에 따라 켜기 위한 래퍼 — 훅은 조건적으로 부를 수 없어 렌더링 여부로 제어한다. */
function DraftSaver({
  draftKey,
  value,
  baseline,
}: {
  draftKey: string;
  value: unknown;
  baseline: unknown;
}) {
  useFormDraftSaver(draftKey, value, { baseline });
  return null;
}

export function PostingForm({
  initial,
  draftKey,
  submitLabel,
  submittingLabel,
  disabled = false,
  initialError = '',
  onSubmit,
}: {
  initial: PostingInput;
  /** 폼 초안을 저장할 키 — 없으면 초안 저장/복원을 끈다. */
  draftKey?: string;
  submitLabel: string;
  submittingLabel: string;
  disabled?: boolean;
  initialError?: string;
  onSubmit: (values: PostingValues) => Promise<void>;
}) {
  const router = useRouter();
  const toast = useToast();
  // 업로드 실패는 폼의 error 문구로 직접 안내하므로 전역 토스트를 끈다.
  const uploadFile = useFileUpload({ localErrors: true });
  const editorRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  // 초안 저장의 baseline은 서버 초기값 — 폼이 그대로면 초안을 지운다.
  const [draftBaseline] = useState(() => postingDraftBaseline(initial));
  const [title, setTitle] = useState(initial.title);
  const [startDate, setStartDate] = useState(initial.startDate);
  const [endDate, setEndDate] = useState(initial.endDate);
  const [eventStartDate, setEventStartDate] = useState(initial.eventStartDate);
  const [eventEndDate, setEventEndDate] = useState(initial.eventEndDate);
  const [host, setHost] = useState(initial.host);
  const [supervisor, setSupervisor] = useState(initial.supervisor);
  const [sponsor, setSponsor] = useState(initial.sponsor);
  const [supporter, setSupporter] = useState(initial.supporter);
  const [targetOther, setTargetOther] = useState(initial.targetOther);
  const [attachments, setAttachments] = useState<Attachment[]>(initial.attachments);
  const [preview, setPreview] = useState<PostingPreview | null>(null);
  const [uploadingAttachments, setUploadingAttachments] = useState(false);
  const [textColor, setTextColor] = useState('#000000');
  const [highlightColor, setHighlightColor] = useState(HIGHLIGHT_COLORS[0]!);
  const [category, setCategory] = useState(initial.category);
  const [targets, setTargets] = useState(initial.targets);
  const [organizerType, setOrganizerType] = useState(initial.organizerType);
  const [prizeAmount, setPrizeAmount] = useState(initial.prizeAmount);
  const [price, setPrice] = useState(String(initial.price));
  const [feePaymentMethod, setFeePaymentMethod] = useState<DirectFeeMethod>(
    directFeeMethod(initial.feePaymentMethod),
  );
  const [feeBankName, setFeeBankName] = useState(initial.feeBankName ?? '');
  const [feeAccountNumber, setFeeAccountNumber] = useState(initial.feeAccountNumber ?? '');
  const [feeAccountHolder, setFeeAccountHolder] = useState(initial.feeAccountHolder ?? '');
  const [feePaymentUrl, setFeePaymentUrl] = useState(initial.feePaymentUrl ?? '');
  // 참가비가 있을 때만 납부 방법을 고른다(비우거나 0이면 무료).
  const hasFee = Number(price) > 0;
  // 포스터는 크롭 모달에서 썸네일 영역까지 함께 확정된 뒤 원본+썸네일을 같이 올린다.
  // durableUrl은 초안 복원용 서버 URL — blob: 미리보기는 새로고침 후 죽으므로 초안에는 이것만 남긴다.
  const [poster, setPoster] = useState<{
    posterFileId: string;
    thumbnailFileId: string;
    previewUrl: string;
    durableUrl: string | null;
  } | null>(null);
  const existingPosterUrl = initial.posterUrl ?? null;
  const [pendingPoster, setPendingPoster] = useState<CropImage | null>(null);
  // OCR 자동 추천 위치 — 포스터를 고른 뒤 백그라운드 인식이 끝나면 늦게 세팅된다.
  const [posterAutoPosition, setPosterAutoPosition] = useState<Position | null>(null);
  // 진행 중인 OCR이 어떤 파일 것인지 구분해, 새 파일을 고른 뒤 늦게 끝나도 덮어쓰지 않게 한다.
  const posterPickSeq = useRef(0);
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const posterObjectUrl = useRef<string | null>(null);
  const [recruit, setRecruit] = useState<'semo' | 'external'>(
    initial.recruitMethod === 'external' ? 'external' : 'semo',
  );
  const [recruitUrl, setRecruitUrl] = useState(initial.recruitUrl ?? '');
  const [summary, setSummary] = useState(initial.summary ?? '');
  const [hashtags, setHashtags] = useState(initial.hashtags ?? '');
  const [topics, setTopics] = useState<string[]>(initial.topics ?? []);
  const [inquiryContact, setInquiryContact] = useState(initial.inquiryContact ?? '');
  const [homepageUrl, setHomepageUrl] = useState(initial.homepageUrl ?? '');
  const [visibility, setVisibility] = useState<'public' | 'private'>(
    initial.visibility ?? 'public',
  );
  // 비제어 본문 에디터의 현재 HTML — 초안에 저장하기 위해 입력 시마다 state에 미러링한다.
  const [descriptionHtml, setDescriptionHtml] = useState(initial.description);
  const [submitting, setSubmitting] = useState(false);
  // 제출 성공 후 초안 저장기를 멈추기 위한 표시 — 지워진 초안이 디바운스 뒤 다시 저장되지 않게 한다.
  const [submitted, setSubmitted] = useState(false);
  // 초안 복원 effect가 끝났는지 — 끝나기 전에는 초안 저장기를 띄우지 않아 복원 전 값으로 초안을 덮지 않게 한다.
  const [restored, setRestored] = useState(false);
  // 불러올지 묻는 중인 임시 저장본 — 선택 전에는 저장기를 띄우지 않아 임시 저장본이 덮이지 않는다.
  const [pendingDraft, setPendingDraft] = useState<{
    value: PostingDraft;
    savedAt: number;
  } | null>(null);
  const [error, setError] = useState('');
  // 검증에 실패한 필드(빨간 테두리로 표시). 해당 필드를 고치기 시작하면 그 필드만 해제한다.
  const [invalid, setInvalid] = useState<ReadonlySet<string>>(new Set());
  const [failSeq, setFailSeq] = useState(0);
  const isInvalid = (key: string) => invalid.has(key);
  const clearInvalid = (...keys: string[]) =>
    setInvalid((prev) =>
      keys.some((k) => prev.has(k)) ? new Set([...prev].filter((k) => !keys.includes(k))) : prev,
    );
  const fail = (keys: string[], message: string) => {
    setInvalid(new Set(keys));
    setFailSeq((n) => n + 1);
    toast.error(message);
  };
  // 검증 실패 회차 — invalid Set은 필드를 고치기 시작할 때도 identity가 바뀌므로, 화면 이동은 제출 실패 시에만 일어나게 별도로 센다.
  useEffect(() => {
    if (failSeq === 0) return;
    const firstInvalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (!firstInvalid) return;
    firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // EditorBox처럼 포커스 불가능한 래퍼가 대상이면 그 안의 본문 에디터로 포커스한다.
    const focusTarget = firstInvalid.matches(
      'input, textarea, select, button, [href], [contenteditable]',
    )
      ? firstInvalid
      : firstInvalid.querySelector<HTMLElement>('[contenteditable]');
    focusTarget?.focus({ preventScroll: true });
  }, [failSeq]);
  const shownError = error || initialError;
  // 저장된 카테고리가 선택지에 없으면(과거 값 등) 사라지지 않도록 옵션에 포함한다.
  const dropdownOptions =
    initial.category && !categories.includes(initial.category)
      ? [{ value: initial.category, label: initial.category }, ...categoryDropdownOptions]
      : categoryDropdownOptions;

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    // 서식 저장 도입 전의 평문 공고는 텍스트로, 이후 공고는 정화한 HTML로 불러온다.
    if (isRichHtml(initial.description)) editor.innerHTML = sanitizeRichHtml(initial.description);
    else editor.innerText = initial.description;
  }, [initial.description]);

  function applyDraft(draft: PostingDraft) {
    setTitle(draft.title);
    setStartDate(draft.startDate);
    setEndDate(draft.endDate);
    setEventStartDate(draft.eventStartDate);
    setEventEndDate(draft.eventEndDate);
    setHost(draft.host);
    setSupervisor(draft.supervisor);
    setSponsor(draft.sponsor);
    setSupporter(draft.supporter);
    setTargetOther(draft.targetOther);
    setAttachments(draft.attachments);
    setCategory(draft.category);
    setTargets(draft.targets);
    setOrganizerType(draft.organizerType);
    setPrizeAmount(draft.prizeAmount);
    setPrice(draft.price ?? String(initial.price));
    setFeePaymentMethod(directFeeMethod(draft.feePaymentMethod ?? initial.feePaymentMethod));
    setFeeBankName(draft.feeBankName ?? initial.feeBankName ?? '');
    setFeeAccountNumber(draft.feeAccountNumber ?? initial.feeAccountNumber ?? '');
    setFeeAccountHolder(draft.feeAccountHolder ?? initial.feeAccountHolder ?? '');
    setFeePaymentUrl(draft.feePaymentUrl ?? initial.feePaymentUrl ?? '');
    setRecruit(draft.recruit);
    setRecruitUrl(draft.recruitUrl);
    setSummary(draft.summary);
    setHashtags(draft.hashtags);
    setTopics(draft.topics.map(normalizeTopic));
    setInquiryContact(draft.inquiryContact);
    setHomepageUrl(draft.homepageUrl ?? initial.homepageUrl ?? '');
    setVisibility(draft.visibility);
    if (draft.poster) {
      setPoster({
        posterFileId: draft.poster.posterFileId,
        thumbnailFileId: draft.poster.thumbnailFileId,
        previewUrl: draft.poster.previewUrl ?? '',
        durableUrl: draft.poster.previewUrl ?? null,
      });
    }
    // 본문은 서버 초기값 effect와 같은 경로(정화한 HTML 또는 평문)로 복원한다.
    const editor = editorRef.current;
    if (editor) {
      if (isRichHtml(draft.description)) editor.innerHTML = sanitizeRichHtml(draft.description);
      else editor.innerText = draft.description;
    }
    setDescriptionHtml(draft.description);
  }

  // 임시 저장본 확인은 마운트 뒤 effect에서 한 번만 — 렌더 중에 localStorage를 읽으면 서버 프리렌더(초안 없음)와
  // 클라이언트 hydration(초안 있음)의 결과가 달라져 hydration mismatch가 난다.
  // 임시 저장본이 있으면 바로 덮어쓰지 않고 모달로 불러올지 묻는다.
  useEffect(() => {
    const entry = draftKey ? readFormDraftEntry(draftKey, isPostingDraft) : null;
    // 마운트 1회 외부 저장소(localStorage) 동기화라 effect 안의 setState가 맞다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (entry) setPendingDraft(entry);
    else setRestored(true);
  }, [draftKey]);

  const restorePendingDraft = () => {
    if (pendingDraft) applyDraft(pendingDraft.value);
    setPendingDraft(null);
    setRestored(true);
  };
  const discardPendingDraft = () => {
    if (draftKey) clearFormDraft(draftKey);
    setPendingDraft(null);
    setRestored(true);
  };
  const pendingPosterRef = useRef<CropImage | null>(null);
  useEffect(() => {
    // 언마운트 정리에서 최신 값을 보기 위해 ref로 미러링한다.
    pendingPosterRef.current = pendingPoster;
  }, [pendingPoster]);
  useEffect(
    () => () => {
      if (posterObjectUrl.current) URL.revokeObjectURL(posterObjectUrl.current);
      if (pendingPosterRef.current) URL.revokeObjectURL(pendingPosterRef.current.url);
    },
    [],
  );

  const toggleTopic = (topic: string) =>
    setTopics((s) => (s.includes(topic) ? s.filter((x) => x !== topic) : [...s, topic]));
  const toggleTarget = (target: (typeof challengeTargets)[number]) =>
    setTargets((s) => (s.includes(target) ? s.filter((x) => x !== target) : [...s, target]));
  // 크기 드롭다운이 포커스를 가져가면 에디터 선택이 풀리므로, 마지막 선택 영역을 기억했다가 복원한다.
  const savedRange = useRef<Range | null>(null);
  // 마지막으로 적용한 글자 크기 — 캐럿 상태에서 입력 중 물질화되는 font[size=7] 변환에 쓴다.
  const lastFontSizePx = useRef<number | null>(null);
  // 캐럿 위치에서 활성인 서식 명령 — 툴 버튼의 눌림 상태로 표시한다.
  const [activeStates, setActiveStates] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const remember = () => {
      const selection = window.getSelection();
      const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
      if (!(range && editorRef.current?.contains(range.commonAncestorContainer))) {
        setActiveStates((prev) => (prev.size ? new Set<string>() : prev));
        return;
      }
      savedRange.current = range.cloneRange();
      // 동일하면 재설정하지 않아 selectionchange 폭주 시 불필요한 리렌더를 막는다.
      const next = new Set<string>();
      for (const key of STATEFUL_COMMAND_KEYS) {
        try {
          if (document.queryCommandState(EDITOR_COMMANDS[key])) next.add(key);
        } catch {
          // 일부 환경(jsdom 등)에서 지원하지 않으면 무시한다.
        }
      }
      setActiveStates((prev) => (sameCommandSet(prev, next) ? prev : next));
    };
    document.addEventListener('selectionchange', remember);
    return () => document.removeEventListener('selectionchange', remember);
  }, []);
  // 드롭다운·색상 선택이 포커스를 가져가 선택 영역이 풀리므로, 기억해 둔 영역을 되살린 뒤 서식을 적용한다.
  const withEditorSelection = (apply: () => void) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    if (savedRange.current) {
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(savedRange.current);
    }
    apply();
  };
  const applyStyled = (command: string, value?: string) => {
    // style 속성으로 결과를 만들어야 하는 명령만 잠깐 켠다(굵게 등은 b/i/u 태그를 유지).
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand(command, false, value);
    document.execCommand('styleWithCSS', false, 'false');
  };
  const applyParagraphStyle = (style: ParagraphStyle) =>
    withEditorSelection(() => void document.execCommand('formatBlock', false, style));
  const applyFontFamily = (family: string) =>
    withEditorSelection(() => {
      if (family) applyStyled('fontName', family);
      else document.execCommand('removeFormat');
    });
  const applyColor = (command: 'foreColor' | 'hiliteColor', color: string) =>
    withEditorSelection(() => applyStyled(command, color));
  // execCommand는 1~7단계 크기만 지원하므로, 최대 단계(7)로 감싼 뒤 고른 px 값의 span으로 바꾼다.
  const applyFontSize = (px: number) =>
    withEditorSelection(() => {
      lastFontSizePx.current = px;
      const editor = editorRef.current;
      if (!editor) return;
      document.execCommand('fontSize', false, '7');
      // 선택 영역이 있으면 font[size=7]이 즉시 생겨 여기서 span이 된다. 캐럿만 있으면 입력이
      // 이어질 때 font 태그가 물질화되므로, onInput의 normalizeFontTags가 같은 px로 변환한다.
      normalizeFontTags(editor, lastFontSizePx.current);
    });
  const runCommand = (command: EditorCommand) => {
    withEditorSelection(() => {});
    if (command === 'image') return imageInputRef.current?.click();
    if (command === 'code') {
      const selected = window.getSelection()?.toString() ?? '';
      if (!selected) return;
      return void document.execCommand('insertHTML', false, `<code>${escapeHtml(selected)}</code>`);
    }
    if (command === 'quote') return void document.execCommand('formatBlock', false, 'blockquote');
    const native = EDITOR_COMMANDS[command];
    if (STYLE_COMMANDS.has(native)) return applyStyled(native);
    document.execCommand(native);
  };

  // 파일 선택 창이 열리면 에디터 선택 영역이 사라지므로 미리 기억했다가 이미지를 그 자리에 넣는다.
  const insertImage = async (file: File) => {
    if (uploadingImage) return;
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
    setUploadingImage(true);
    let image: Awaited<ReturnType<typeof compressToWebP>> | undefined;
    try {
      image = await compressToWebP(file, AD_IMAGE_PRESETS.hero);
      const finalized = await uploadFile(image.file, { bucket: 'public' });
      if (!finalized.url) throw new globalThis.Error('이미지 주소를 받지 못했습니다.');
      const editor = editorRef.current;
      if (!editor) return;
      editor.focus();
      if (range && editor.contains(range.commonAncestorContainer)) {
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
      document.execCommand('insertImage', false, finalized.url);
    } catch {
      setError('이미지 업로드에 실패했습니다. 다시 시도해주세요.');
    } finally {
      if (image) URL.revokeObjectURL(image.previewUrl);
      setUploadingImage(false);
    }
  };

  // 파일을 고르는 즉시 썸네일 크롭 모달을 연다 — 확인 시에만 업로드가 시작된다.
  const choosePoster = async (file: File) => {
    if (uploadingPoster) return;
    if (!POSTER_TYPES.includes(file.type))
      return setError('포스터는 JPG, PNG, WebP 이미지만 올릴 수 있습니다.');
    if (file.size > MAX_POSTER_BYTES) return setError('포스터는 20MB 이하만 올릴 수 있습니다.');
    setError('');
    try {
      const image = await readImage(file);
      setPendingPoster(image);
      // 이전 파일의 자동 추천이 남지 않게 먼저 비우고, 새 선택의 OCR만 적용되게 표시한다.
      const pickSeq = ++posterPickSeq.current;
      setPosterAutoPosition(null);
      // 모달은 즉시 열고(중앙 시작) 백그라운드에서 OCR을 돌린다. 제목과 본문 innerText를
      // 함께 넣어 포스터에 적힌 공고 글자가 썸네일 중심이 되도록 위치를 추천한다.
      // 인식 실패·매칭 없음은 null로 끝나 기존처럼 중앙을 그대로 쓴다(실패는 경고 로그만 남긴다).
      void recommendPosterCropPosition(
        image,
        [title.trim(), editorRef.current?.innerText ?? ''].filter((text) => text.trim().length > 0),
        POSTER_THUMBNAIL_ASPECT,
      ).then((position) => {
        if (position && posterPickSeq.current === pickSeq) {
          setPosterAutoPosition(position);
        }
      });
    } catch (cause) {
      setPendingPoster(null);
      setError(cropErrorMessage(cause));
    }
  };
  const cancelPosterCrop = () => {
    posterPickSeq.current += 1;
    setPosterAutoPosition(null);
    if (pendingPosterRef.current) URL.revokeObjectURL(pendingPosterRef.current.url);
    setPendingPoster(null);
  };
  // 모달에서 크롭을 확정하면 원본 포스터와 잘라낸 썸네일 WebP를 함께 올린다.
  const confirmPosterCrop = async (thumbnail: File) => {
    const pending = pendingPosterRef.current;
    posterPickSeq.current += 1;
    setPosterAutoPosition(null);
    if (pending) URL.revokeObjectURL(pending.url);
    setPendingPoster(null);
    if (!pending) return;
    await uploadPoster(pending.file, thumbnail);
  };

  // 포스터는 압축·리사이즈·변환 없이 원본 파일 그대로 올린다(서버가 purpose=poster일 때만 원본을 보존).
  // 썸네일은 크롭 결과 WebP라 purpose 없이 올려도 서버가 그대로 받는다.
  const uploadPoster = async (file: File, thumbnail: File) => {
    if (uploadingPoster) return;
    setError('');
    setUploadingPoster(true);
    try {
      const [uploadedPoster, uploadedThumbnail] = await Promise.all([
        uploadFile(file, { bucket: 'public', purpose: 'poster' }),
        uploadFile(thumbnail, { bucket: 'public' }),
      ]);
      // 둘 다 성공한 뒤에만 폼 상태를 교체한다 — 하나만 올라간 부분 상태를 남기지 않는다.
      // 원본은 보관용이고, 작성 화면에서는 사용자가 확정한 크롭 썸네일을 그대로 보여준다.
      const previewUrl = URL.createObjectURL(thumbnail);
      if (posterObjectUrl.current) URL.revokeObjectURL(posterObjectUrl.current);
      posterObjectUrl.current = previewUrl;
      setPoster({
        posterFileId: uploadedPoster.fileId,
        thumbnailFileId: uploadedThumbnail.fileId,
        previewUrl,
        durableUrl: uploadedThumbnail.url,
      });
    } catch {
      setError('포스터 업로드에 실패했습니다. 다시 시도해주세요.');
    } finally {
      setUploadingPoster(false);
    }
  };

  const uploadAttachments = async (selected: File[]) => {
    if (uploadingAttachments || selected.length === 0) return;
    if (attachments.length + selected.length > MAX_ATTACHMENTS)
      return setError(`첨부파일은 최대 ${MAX_ATTACHMENTS}개까지 올릴 수 있습니다.`);
    const rejected = selected.find((file) => !attachmentContentType(file));
    if (rejected)
      return setError(`${rejected.name}: 지원하지 않는 파일 형식입니다. (PDF, 문서, 압축, 이미지)`);
    const oversized = selected.find((file) => file.size > MAX_ATTACHMENT_BYTES);
    if (oversized) return setError(`${oversized.name}: 파일은 10MB 이하만 올릴 수 있습니다.`);
    setError('');
    setUploadingAttachments(true);
    try {
      const uploaded: Attachment[] = [];
      for (const file of selected) {
        const contentType = attachmentContentType(file)!;
        const { fileId } = await uploadFile(file, { bucket: 'private', contentType });
        uploaded.push({ fileId, name: file.name, size: file.size });
      }
      setAttachments((current) => [...current, ...uploaded]);
    } catch {
      setError('첨부파일 업로드에 실패했습니다. 다시 시도해주세요.');
    } finally {
      setUploadingAttachments(false);
    }
  };

  // 현재 입력값으로 상세 페이지 미리보기를 만든다(저장 없음). 본문은 게시 때와 같이 정화한다.
  const openPreview = () => {
    const editor = editorRef.current;
    if (editor) normalizeFontTags(editor, lastFontSizePx.current);
    const hasContent = Boolean(editor?.querySelector('img')) || Boolean(editor?.innerText.trim());
    setPreview({
      posterUrl: poster?.previewUrl ?? existingPosterUrl,
      title: title.trim(),
      host: host.trim(),
      supervisor: supervisor.trim(),
      sponsor: sponsor.trim(),
      supporter: supporter.trim(),
      eligibility: targets
        .map((target) => (target === '기타' && targetOther.trim() ? targetOther.trim() : target))
        .join(', '),
      category,
      topics,
      startDate,
      endDate,
      eventStartDate,
      eventEndDate,
      summary: summary.trim(),
      hashtags: hashtags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
      descriptionHtml: hasContent ? sanitizeRichHtml(editor?.innerHTML ?? '').trim() : '',
      attachments,
      inquiryContact: inquiryContact.trim(),
      externalUrl: recruit === 'external' ? recruitUrl.trim() || null : null,
    });
  };

  // 초안에 저장할 현재 폼 값 — 키 순서는 postingDraftBaseline과 같아야 baseline 비교가 성립한다.
  const draftValues: PostingDraft = {
    title,
    description: descriptionHtml,
    startDate,
    endDate,
    eventStartDate,
    eventEndDate,
    host,
    supervisor,
    sponsor,
    supporter,
    targetOther,
    attachments,
    category,
    targets,
    organizerType,
    prizeAmount,
    price,
    feePaymentMethod,
    feeBankName,
    feeAccountNumber,
    feeAccountHolder,
    feePaymentUrl,
    poster: poster
      ? {
          posterFileId: poster.posterFileId,
          thumbnailFileId: poster.thumbnailFileId,
          ...(poster.durableUrl ? { previewUrl: poster.durableUrl } : {}),
        }
      : null,
    recruit,
    recruitUrl,
    summary,
    hashtags,
    topics,
    inquiryContact,
    homepageUrl,
    visibility,
  };

  async function submit() {
    setError('');
    setInvalid(new Set());
    const editor = editorRef.current;
    // 저장 직전까지 남은 font 태그 잔재까지 span으로 바꿔 정화에서 서식이 사라지지 않게 한다.
    if (editor) normalizeFontTags(editor, lastFontSizePx.current);
    const hasContent = Boolean(editor?.querySelector('img')) || Boolean(editor?.innerText.trim());
    const description = hasContent ? sanitizeRichHtml(editor?.innerHTML ?? '').trim() : '';
    const parsedPrizeAmount = prizeAmount === '' ? null : Number(prizeAmount);
    // 비워 두면 무료(0원)로 저장한다.
    const parsedPrice = price.trim() === '' ? 0 : Number(price);
    const missing = [
      !title.trim() && 'title',
      !description && 'description',
      !startDate && 'startDate',
      !endDate && 'endDate',
    ].filter((key): key is string => Boolean(key));
    if (missing.length) return fail(missing, '제목, 상세정보, 접수 기간을 입력해 주세요.');
    if (title !== initial.title && title.trim().length > TITLE_MAX_LENGTH)
      return fail(['title'], `제목은 ${TITLE_MAX_LENGTH}자 이하로 입력해 주세요.`);
    if (!host.trim()) return fail(['host'], '주최를 입력해 주세요.');
    if (Boolean(eventStartDate) !== Boolean(eventEndDate))
      return fail(
        [eventStartDate ? 'eventEndDate' : 'eventStartDate'],
        '행사 기간은 시작일과 종료일을 함께 입력해 주세요.',
      );
    if (eventStartDate && eventEndDate < eventStartDate)
      return fail(['eventEndDate'], '행사 종료일은 시작일 이후여야 합니다.');
    if (
      parsedPrizeAmount !== null &&
      (!Number.isInteger(parsedPrizeAmount) || parsedPrizeAmount < 0)
    )
      return fail(['prizeAmount'], '총상금은 0 이상의 정수(만원)로 입력해 주세요.');
    // 서버 price 컬럼이 integer라 그 범위를 넘지 않게 막는다.
    if (!Number.isInteger(parsedPrice) || parsedPrice < 0 || parsedPrice > MAX_PRICE)
      return fail(['price'], '참가비는 0 이상의 정수(원)로 입력해 주세요.');
    // 무료면 납부 정보는 버리고 기본값(semochall = 받을 참가비 없음)으로 보낸다.
    const feeMethod: FeePaymentMethod = parsedPrice > 0 ? feePaymentMethod : 'semochall';
    const trimmedFeeUrl = feePaymentUrl.trim();
    if (feeMethod === 'bank_transfer') {
      const missingBank = [
        !feeBankName.trim() && 'feeBankName',
        !feeAccountNumber.trim() && 'feeAccountNumber',
        !feeAccountHolder.trim() && 'feeAccountHolder',
      ].filter((key): key is string => Boolean(key));
      if (missingBank.length)
        return fail(missingBank, '참가비를 받을 은행명·계좌번호·예금주를 입력해 주세요.');
    }
    if (feeMethod === 'external_link' && !isHttpUrl(trimmedFeeUrl))
      return fail(
        ['feePaymentUrl'],
        '참가비 결제 링크는 http(s)://로 시작하는 올바른 URL이어야 합니다.',
      );
    if (endDate < startDate)
      return fail(['endDate'], '접수 종료 시각은 시작 시각 이후여야 합니다.');
    const trimmedRecruitUrl = recruitUrl.trim();
    const normalizedHashtags = [
      ...new Set(
        hashtags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
      ),
    ];
    // 서버 DTO 한도(description 100,000자(서식 포함) / hashtags 20개·각 50자)를 미리 검사해 이해 가능한 문구로 안내한다.
    if (description.length > 100_000)
      return fail(['description'], '상세정보가 너무 깁니다. 내용을 줄여 주세요.');
    if (normalizedHashtags.length > 20)
      return fail(['hashtags'], '해시태그는 최대 20개까지 입력할 수 있습니다.');
    if (normalizedHashtags.some((tag) => tag.length > 50))
      return fail(['hashtags'], '해시태그는 각 50자 이하로 입력해 주세요.');
    if (recruit === 'external') {
      if (!trimmedRecruitUrl) return fail(['recruitUrl'], '외부 지원 링크 URL을 입력해 주세요.');
      if (!isHttpUrl(trimmedRecruitUrl))
        return fail(
          ['recruitUrl'],
          '외부 지원 링크는 http(s)://로 시작하는 올바른 URL이어야 합니다.',
        );
    }
    const trimmedHomepageUrl = homepageUrl.trim();
    if (trimmedHomepageUrl && !isHttpUrl(trimmedHomepageUrl))
      return fail(
        ['homepageUrl'],
        '홈페이지 링크는 http(s)://로 시작하는 올바른 URL이어야 합니다.',
      );
    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        description,
        price: parsedPrice,
        feePaymentMethod: feeMethod,
        feeBankName: feeMethod === 'bank_transfer' ? feeBankName.trim() : null,
        feeAccountNumber: feeMethod === 'bank_transfer' ? feeAccountNumber.trim() : null,
        feeAccountHolder: feeMethod === 'bank_transfer' ? feeAccountHolder.trim() : null,
        feePaymentUrl: feeMethod === 'external_link' ? trimmedFeeUrl : null,
        startDate: new Date(startDate).toISOString(),
        endDate: new Date(endDate).toISOString(),
        eventStartDate: eventStartDate ? toLocalBoundary(eventStartDate, false) : null,
        eventEndDate: eventEndDate ? toLocalBoundary(eventEndDate, true) : null,
        host: host.trim(),
        supervisor: supervisor.trim() || null,
        sponsor: sponsor.trim() || null,
        supporter: supporter.trim() || null,
        targetOther: targets.includes('기타') ? targetOther.trim() || null : null,
        attachments,
        category: category || null,
        targets,
        organizerType: organizerType || null,
        prizeAmount: parsedPrizeAmount,
        ...(poster
          ? { posterFileId: poster.posterFileId, thumbnailFileId: poster.thumbnailFileId }
          : {}),
        recruitMethod: recruit === 'semo' ? 'seMOchall' : 'external',
        ...(recruit === 'external' ? { recruitUrl: trimmedRecruitUrl } : {}),
        summary: summary.trim() || null,
        hashtags: normalizedHashtags,
        topics,
        inquiryContact: inquiryContact.trim() || null,
        homepageUrl: trimmedHomepageUrl || null,
        visibility,
      });
      // 성공 시 초안을 지우고 저장기를 멈춘다 — 실패하면 초안을 남겨 다시 시도할 수 있게 한다.
      if (draftKey) {
        setSubmitted(true);
        clearFormDraft(draftKey);
      }
    } catch (cause) {
      setError(adError(cause));
    } finally {
      setSubmitting(false);
    }
  }

  const radioIcon = (on: boolean) => `${ICON}/figma-radio-${on ? 'on' : 'off'}.svg`;
  return (
    <FormWrap ref={formRef}>
      {draftKey && restored && !submitted ? (
        <DraftSaver draftKey={draftKey} value={draftValues} baseline={draftBaseline} />
      ) : null}
      <UploadSection>
        <FieldLabel>포스터</FieldLabel>
        <SpecList aria-label="포스터 파일 규격">
          <li>
            <b>파일 형식</b> JPG · PNG · WebP (압축·변환 없이 원본 그대로 올라갑니다)
          </li>
          <li>
            <b>용량</b> 20MB 이하
          </li>
          <li>
            <b>권장 크기</b> 세로형 포스터, 가로 800px 이상(작으면 썸네일이 흐려 보일 수 있어요)
          </li>
          <li>
            <b>카드 썸네일</b> 416×415px(약 1:1) — 업로드 후 카드에 보일 영역을 직접 고릅니다
          </li>
          <li>
            <b>배너 광고</b> PC 822×193px · 모바일 350×100px
          </li>
        </SpecList>
        <Uploader hasPoster={Boolean(poster?.previewUrl || existingPosterUrl)}>
          <input
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void choosePoster(file);
            }}
          />
          {poster?.previewUrl || existingPosterUrl ? (
            <PosterPreview
              src={poster?.previewUrl ?? existingPosterUrl ?? ''}
              alt="포스터 미리보기"
              cropped={Boolean(poster)}
            />
          ) : (
            <>
              <UploadMark src={`${ICON}/fileuploader.webp`} alt="" />
              <UploadText>파일 찾기</UploadText>
            </>
          )}
        </Uploader>
        {(poster?.previewUrl || existingPosterUrl) && (
          <UploadText>선택한 썸네일 영역이 표시됩니다</UploadText>
        )}
        {uploadingPoster && <UploadText>포스터를 업로드하는 중입니다…</UploadText>}
      </UploadSection>
      {pendingPoster ? (
        <ImageCropModal
          image={pendingPoster}
          aspectRatio={POSTER_THUMBNAIL_ASPECT}
          previewWidth={400}
          title="썸네일 영역 선택"
          description="드래그해서 카드에 보일 영역을 지정한 뒤 확인해주세요. 원본 포스터는 그대로 유지됩니다."
          previewAlt="포스터 썸네일 자르기 미리보기"
          autoPosition={posterAutoPosition}
          onCancel={cancelPosterCrop}
          onConfirm={(file) => void confirmPosterCrop(file)}
        />
      ) : null}

      <Body>
        <TitleSection>
          <TitleInput
            placeholder={`제목을 입력해주세요 (최대 ${TITLE_MAX_LENGTH}자)`}
            aria-label="공고 제목"
            aria-describedby="posting-title-count"
            value={title}
            maxLength={TITLE_MAX_LENGTH}
            aria-invalid={isInvalid('title')}
            onChange={(e) => {
              setTitle(e.target.value);
              clearInvalid('title');
            }}
          />
          <TitleCount id="posting-title-count">
            {title.length}/{TITLE_MAX_LENGTH}
          </TitleCount>
          <Roles aria-label="접수 기간과 행사 기간">
            <RoleRow>
              <RoleLabel>접수 기간</RoleLabel>
              <DatePickerField
                withTime
                defaultTime="00:00"
                value={startDate}
                onChange={(v) => {
                  setStartDate(v);
                  clearInvalid('startDate');
                }}
                invalid={isInvalid('startDate')}
                aria-label="접수 시작 일시"
              />
              <RangeTilde>~</RangeTilde>
              <DatePickerField
                withTime
                defaultTime="23:59"
                value={endDate}
                onChange={(v) => {
                  setEndDate(v);
                  clearInvalid('endDate');
                }}
                invalid={isInvalid('endDate')}
                aria-label="접수 종료 일시"
              />
            </RoleRow>
            <RoleRow>
              <RoleLabel>행사 기간</RoleLabel>
              <DatePickerField
                value={eventStartDate}
                onChange={(v) => {
                  setEventStartDate(v);
                  clearInvalid('eventStartDate');
                }}
                invalid={isInvalid('eventStartDate')}
                aria-label="행사 시작일"
              />
              <RangeTilde>~</RangeTilde>
              <DatePickerField
                value={eventEndDate}
                onChange={(v) => {
                  setEventEndDate(v);
                  clearInvalid('eventEndDate');
                }}
                invalid={isInvalid('eventEndDate')}
                aria-label="행사 종료일"
              />
            </RoleRow>
          </Roles>
        </TitleSection>

        <Fields>
          <FieldBlock>
            <FieldLabel>설명문구를 적어주세요.</FieldLabel>
            <LineInput
              aria-label="설명문구"
              value={summary}
              maxLength={300}
              onChange={(e) => setSummary(e.target.value)}
            />
          </FieldBlock>
          <FieldBlock>
            <FieldLabel>해시태그를 적어주세요.</FieldLabel>
            <LineInput
              aria-label="해시태그"
              value={hashtags}
              aria-invalid={isInvalid('hashtags')}
              onChange={(e) => {
                setHashtags(e.target.value);
                clearInvalid('hashtags');
              }}
            />
          </FieldBlock>

          <FieldBlock wide>
            <FieldLabel>카테고리</FieldLabel>
            <FullWidthField>
              <Dropdown
                options={dropdownOptions}
                value={category || undefined}
                placeholder="종류를 선택하세요"
                size="L"
                aria-label="카테고리"
                onChange={setCategory}
              />
            </FullWidthField>
          </FieldBlock>
          <FieldBlock wide>
            <FieldLabel>주제</FieldLabel>
            <TopicChips role="group" aria-label="주제">
              {topicChips.map((topic) => (
                <Chip
                  key={topic}
                  type="button"
                  selected={topics.includes(topic)}
                  aria-pressed={topics.includes(topic)}
                  onClick={() => toggleTopic(topic)}
                >
                  {topic}
                </Chip>
              ))}
            </TopicChips>
          </FieldBlock>

          <FieldBlock>
            <FieldLabel>대상</FieldLabel>
            <Chips role="group" aria-label="대상">
              <ChipRow>
                {challengeTargets.map((target) => (
                  <Chip
                    key={target}
                    type="button"
                    selected={targets.includes(target)}
                    aria-pressed={targets.includes(target)}
                    onClick={() => toggleTarget(target)}
                  >
                    {target}
                  </Chip>
                ))}
              </ChipRow>
            </Chips>
            {targets.includes('기타') && (
              <LineInput
                aria-label="대상 기타 내용"
                value={targetOther}
                maxLength={100}
                onChange={(e) => setTargetOther(e.target.value)}
              />
            )}
          </FieldBlock>

          <FieldBlock>
            <FieldLabel>주최 (필수)</FieldLabel>
            <LineInput
              aria-label="주최"
              value={host}
              maxLength={200}
              required
              aria-invalid={isInvalid('host')}
              onChange={(e) => {
                setHost(e.target.value);
                clearInvalid('host');
              }}
            />
          </FieldBlock>
          <FieldBlock>
            <FieldLabel>주관</FieldLabel>
            <LineInput
              aria-label="주관"
              value={supervisor}
              maxLength={200}
              onChange={(e) => setSupervisor(e.target.value)}
            />
          </FieldBlock>
          <FieldBlock>
            <FieldLabel>협찬</FieldLabel>
            <LineInput
              aria-label="협찬"
              value={sponsor}
              maxLength={200}
              onChange={(e) => setSponsor(e.target.value)}
            />
          </FieldBlock>
          <FieldBlock>
            <FieldLabel>후원</FieldLabel>
            <LineInput
              aria-label="후원"
              value={supporter}
              maxLength={200}
              onChange={(e) => setSupporter(e.target.value)}
            />
          </FieldBlock>

          <FieldBlock wide>
            <FieldLabel>주최기관 유형</FieldLabel>
            <FullWidthField>
              <Dropdown
                options={organizerTypeOptions}
                value={organizerType || undefined}
                placeholder="선택 안 함"
                size="L"
                aria-label="주최기관 유형"
                onChange={(value) => setOrganizerType(value as (typeof organizerTypes)[number])}
              />
            </FullWidthField>
          </FieldBlock>
          <FieldBlock wide>
            <FieldLabel>총상금(만원)</FieldLabel>
            <LineInput
              type="number"
              min={0}
              step={1}
              value={prizeAmount}
              aria-invalid={isInvalid('prizeAmount')}
              onChange={(e) => {
                setPrizeAmount(e.target.value);
                clearInvalid('prizeAmount');
              }}
              aria-label="총상금(만원)"
            />
          </FieldBlock>

          <FieldBlock wide>
            <FieldLabel>참가비(원)</FieldLabel>
            <LineInput
              type="number"
              min={0}
              step={1}
              value={price}
              placeholder="0원이면 무료"
              aria-invalid={isInvalid('price')}
              onChange={(e) => {
                setPrice(e.target.value);
                clearInvalid('price');
              }}
              aria-label="참가비(원)"
            />
          </FieldBlock>

          {hasFee && (
            <FieldBlock wide>
              <FieldLabel>참가비 납부 방법</FieldLabel>
              <RadioColumn>
                <RadioOption>
                  <RadioInput
                    type="radio"
                    name="feePaymentMethod"
                    checked={feePaymentMethod === 'bank_transfer'}
                    onChange={() => setFeePaymentMethod('bank_transfer')}
                  />
                  <RadioIcon src={radioIcon(feePaymentMethod === 'bank_transfer')} alt="" />
                  계좌 입금
                </RadioOption>
                {feePaymentMethod === 'bank_transfer' && (
                  <TwoCol>
                    <FieldBlock>
                      <LineInput
                        aria-label="은행명"
                        placeholder="은행명"
                        value={feeBankName}
                        maxLength={50}
                        aria-invalid={isInvalid('feeBankName')}
                        onChange={(e) => {
                          setFeeBankName(e.target.value);
                          clearInvalid('feeBankName');
                        }}
                      />
                    </FieldBlock>
                    <FieldBlock>
                      <LineInput
                        aria-label="계좌번호"
                        placeholder="계좌번호"
                        inputMode="numeric"
                        value={feeAccountNumber}
                        maxLength={50}
                        aria-invalid={isInvalid('feeAccountNumber')}
                        onChange={(e) => {
                          setFeeAccountNumber(e.target.value);
                          clearInvalid('feeAccountNumber');
                        }}
                      />
                    </FieldBlock>
                    <FieldBlock>
                      <LineInput
                        aria-label="예금주"
                        placeholder="예금주"
                        value={feeAccountHolder}
                        maxLength={50}
                        aria-invalid={isInvalid('feeAccountHolder')}
                        onChange={(e) => {
                          setFeeAccountHolder(e.target.value);
                          clearInvalid('feeAccountHolder');
                        }}
                      />
                    </FieldBlock>
                  </TwoCol>
                )}
                <RoleRow>
                  <RadioOption>
                    <RadioInput
                      type="radio"
                      name="feePaymentMethod"
                      checked={feePaymentMethod === 'external_link'}
                      onChange={() => setFeePaymentMethod('external_link')}
                    />
                    <RadioIcon src={radioIcon(feePaymentMethod === 'external_link')} alt="" />
                    자체 결제 링크
                  </RadioOption>
                  {feePaymentMethod === 'external_link' && (
                    <LinkInput
                      type="url"
                      aria-label="참가비 결제 링크"
                      value={feePaymentUrl}
                      maxLength={2048}
                      aria-invalid={isInvalid('feePaymentUrl')}
                      onChange={(e) => {
                        setFeePaymentUrl(e.target.value);
                        clearInvalid('feePaymentUrl');
                      }}
                      placeholder="https://example.com/pay"
                    />
                  )}
                </RoleRow>
              </RadioColumn>
            </FieldBlock>
          )}

          <FieldBlock wide>
            <FieldLabel>모집방법</FieldLabel>
            <RadioColumn>
              <RadioOption>
                <RadioInput
                  type="radio"
                  name="recruit"
                  checked={recruit === 'semo'}
                  onChange={() => setRecruit('semo')}
                />
                <RadioIcon src={radioIcon(recruit === 'semo')} alt="" />
                세모챌에서 만들기
              </RadioOption>
              <RoleRow>
                <RadioOption>
                  <RadioInput
                    type="radio"
                    name="recruit"
                    checked={recruit === 'external'}
                    onChange={() => setRecruit('external')}
                  />
                  <RadioIcon src={radioIcon(recruit === 'external')} alt="" />
                  외부 링크 추가
                </RadioOption>
                {recruit === 'external' && (
                  <LinkInput
                    type="url"
                    aria-label="외부 링크"
                    value={recruitUrl}
                    maxLength={2048}
                    aria-invalid={isInvalid('recruitUrl')}
                    onChange={(event) => {
                      setRecruitUrl(event.target.value);
                      clearInvalid('recruitUrl');
                    }}
                    placeholder="https://example.com/apply"
                    aria-required
                  />
                )}
              </RoleRow>
            </RadioColumn>
          </FieldBlock>

          <FieldBlock wide>
            <FieldLabel>홈페이지 링크</FieldLabel>
            <LineInput
              type="url"
              aria-label="홈페이지 링크"
              value={homepageUrl}
              maxLength={2048}
              aria-invalid={isInvalid('homepageUrl')}
              onChange={(event) => {
                setHomepageUrl(event.target.value);
                clearInvalid('homepageUrl');
              }}
              placeholder="https://example.com"
            />
          </FieldBlock>

          <FieldBlock>
            <FieldLabel>첨부파일</FieldLabel>
            <FileUploader
              multiple
              accept={ATTACHMENT_ACCEPT}
              aria-label="첨부파일 선택"
              label={uploadingAttachments ? '업로드 중…' : '파일을 업로드해 주세요'}
              disabled={uploadingAttachments || attachments.length >= MAX_ATTACHMENTS}
              onFiles={(selected) => void uploadAttachments(selected)}
            />
            <SpecList aria-label="첨부파일 규격">
              <li>
                <b>파일 형식</b> PDF · HWP · HWPX · DOCX · XLSX · PPTX · ZIP · JPG · PNG · WebP
              </li>
              <li>
                <b>용량·개수</b> 파일당 10MB 이하, 최대 {MAX_ATTACHMENTS}개
              </li>
              <li>DOC · XLS · PPT 등 구버전 오피스 파일은 새 형식으로 저장한 뒤 올려주세요</li>
            </SpecList>
            {attachments.length > 0 && (
              <AttachList aria-label="첨부파일 목록">
                {attachments.map((file) => (
                  <AttachItem key={file.fileId}>
                    <span>
                      {file.name} <small>({formatBytes(file.size)})</small>
                    </span>
                    <button
                      type="button"
                      aria-label={`${file.name} 삭제`}
                      onClick={() =>
                        setAttachments((list) => list.filter((x) => x.fileId !== file.fileId))
                      }
                    >
                      삭제
                    </button>
                  </AttachItem>
                ))}
              </AttachList>
            )}
          </FieldBlock>

          <FieldBlock>
            <FieldLabel>문의연락처</FieldLabel>
            <ContactInput
              aria-label="문의연락처"
              value={inquiryContact}
              maxLength={200}
              onChange={(e) => setInquiryContact(e.target.value)}
            />
          </FieldBlock>

          <FieldBlock wide>
            <FieldLabel>공개</FieldLabel>
            <RadioColumn>
              <RadioOption>
                <RadioInput
                  type="radio"
                  name="visibility"
                  checked={visibility === 'public'}
                  onChange={() => setVisibility('public')}
                />
                <RadioIcon src={radioIcon(visibility === 'public')} alt="" />
                공개
              </RadioOption>
              <RadioOption>
                <RadioInput
                  type="radio"
                  name="visibility"
                  checked={visibility === 'private'}
                  onChange={() => setVisibility('private')}
                />
                <RadioIcon src={radioIcon(visibility === 'private')} alt="" />
                비공개
              </RadioOption>
            </RadioColumn>
          </FieldBlock>
          <FieldBlock>
            <FieldLabel>상세정보를 적어주세요.</FieldLabel>
            <EditorBox aria-invalid={isInvalid('description')}>
              <MenuBar role="toolbar" aria-label="텍스트 에디터">
                <ToolGroup borderless>
                  <Tip label="문단 스타일">
                    <ToolDrop onMouseDown={keepEditorFocus}>
                      <Dropdown
                        size="S"
                        width={88}
                        aria-label="문단 스타일"
                        value=""
                        placeholder="문단"
                        options={PARAGRAPH_STYLES}
                        onChange={(value) => applyParagraphStyle(value as ParagraphStyle)}
                      />
                    </ToolDrop>
                  </Tip>
                  <Tip label="글꼴">
                    <ToolDrop onMouseDown={keepEditorFocus}>
                      <Dropdown
                        size="S"
                        width={104}
                        aria-label="글꼴"
                        value=""
                        placeholder="글꼴"
                        options={FONT_FAMILIES.map(({ label }) => ({ value: label, label }))}
                        onChange={(value) => {
                          const family = FONT_FAMILIES.find((f) => f.label === value);
                          if (family) applyFontFamily(family.value);
                        }}
                      />
                    </ToolDrop>
                  </Tip>
                  <Tip label="글자 크기">
                    <ToolDrop onMouseDown={keepEditorFocus}>
                      <Dropdown
                        size="S"
                        width={88}
                        aria-label="글자 크기"
                        value=""
                        placeholder="크기"
                        options={FONT_SIZES.map((px) => ({ value: String(px), label: `${px}px` }))}
                        onChange={(value) => applyFontSize(Number(value))}
                      />
                    </ToolDrop>
                  </Tip>
                </ToolGroup>
                <ToolGroup>
                  <ToolBtn
                    onRun={runCommand}
                    label="되돌리기"
                    icon="figma-undo.svg"
                    command="undo"
                  />
                  <ToolBtn
                    onRun={runCommand}
                    label="다시 실행"
                    icon="figma-redo.svg"
                    command="redo"
                  />
                </ToolGroup>
                <ToolGroup>
                  <ToolBtn
                    onRun={runCommand}
                    label="굵게"
                    icon="figma-bold.svg"
                    command="bold"
                    active={activeStates.has('bold')}
                  />
                  <ToolBtn
                    onRun={runCommand}
                    label="기울임"
                    icon="figma-italic.svg"
                    command="italic"
                    active={activeStates.has('italic')}
                  />
                  <ToolBtn
                    onRun={runCommand}
                    label="밑줄"
                    icon="figma-underline.svg"
                    command="underline"
                    active={activeStates.has('underline')}
                  />
                  <ToolBtn
                    onRun={runCommand}
                    label="취소선"
                    icon="figma-strike.svg"
                    command="strike"
                    active={activeStates.has('strike')}
                  />
                  <ToolBtn
                    onRun={runCommand}
                    label="인라인 코드"
                    icon="figma-code.svg"
                    command="code"
                  />
                  <ToolBtn
                    onRun={runCommand}
                    label="서식 지우기"
                    icon="figma-clear-format.svg"
                    command="clear"
                  />
                </ToolGroup>
                <ToolGroup>
                  <ToolBtn
                    onRun={runCommand}
                    label="위 첨자"
                    glyph={<ScriptGlyph>x²</ScriptGlyph>}
                    command="superscript"
                    active={activeStates.has('superscript')}
                  />
                  <ToolBtn
                    onRun={runCommand}
                    label="아래 첨자"
                    glyph={<ScriptGlyph>x₂</ScriptGlyph>}
                    command="subscript"
                    active={activeStates.has('subscript')}
                  />
                  <ColorPalette
                    label="글자 색"
                    mark="A"
                    colors={TEXT_COLORS}
                    current={textColor}
                    onPick={(color) => {
                      setTextColor(color);
                      applyColor('foreColor', color);
                    }}
                  />
                  <ColorPalette
                    label="배경(형광펜) 색"
                    mark="가"
                    colors={HIGHLIGHT_COLORS}
                    current={highlightColor}
                    onPick={(color) => {
                      setHighlightColor(color);
                      applyColor('hiliteColor', color);
                    }}
                  />
                </ToolGroup>
                <ToolGroup>
                  <ToolBtn
                    onRun={runCommand}
                    label="왼쪽 정렬"
                    glyph={<AlignGlyph kind="left" />}
                    command="alignLeft"
                    active={activeStates.has('alignLeft')}
                  />
                  <ToolBtn
                    onRun={runCommand}
                    label="가운데 정렬"
                    glyph={<AlignGlyph kind="center" />}
                    command="alignCenter"
                    active={activeStates.has('alignCenter')}
                  />
                  <ToolBtn
                    onRun={runCommand}
                    label="오른쪽 정렬"
                    glyph={<AlignGlyph kind="right" />}
                    command="alignRight"
                    active={activeStates.has('alignRight')}
                  />
                  <ToolBtn
                    onRun={runCommand}
                    label="양쪽 정렬"
                    glyph={<AlignGlyph kind="justify" />}
                    command="alignJustify"
                    active={activeStates.has('alignJustify')}
                  />
                </ToolGroup>
                <ToolGroup>
                  <ToolBtn
                    onRun={runCommand}
                    label="글머리 기호 목록"
                    icon="figma-bullet-list.svg"
                    command="bullet"
                    active={activeStates.has('bullet')}
                  />
                  <ToolBtn
                    onRun={runCommand}
                    label="번호 매기기 목록"
                    icon="figma-number-list.svg"
                    command="number"
                    active={activeStates.has('number')}
                  />
                </ToolGroup>
                <ToolGroup>
                  <LinkTool savedRange={savedRange} withEditorSelection={withEditorSelection} />
                  <ToolBtn
                    onRun={runCommand}
                    label="이미지"
                    icon="figma-image.svg"
                    command="image"
                  />
                  <ToolBtn onRun={runCommand} label="인용" icon="figma-quote.svg" command="quote" />
                  <ToolBtn onRun={runCommand} label="구분선" icon="figma-rule.svg" command="rule" />
                </ToolGroup>
              </MenuBar>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                aria-label="본문 이미지 선택"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void insertImage(file);
                }}
              />
              <ContentsArea
                ref={editorRef}
                onPaste={(event) => {
                  // 외부 서식·이미지가 섞여 들어오지 않게 텍스트만 붙여 넣는다.
                  event.preventDefault();
                  document.execCommand(
                    'insertText',
                    false,
                    event.clipboardData.getData('text/plain'),
                  );
                }}
                onInput={(event) => {
                  clearInvalid('description');
                  const el = event.currentTarget;
                  // 모두 지운 뒤 남는 <br>/<div> 때문에 placeholder(:empty)가 사라지는 것을 막는다.
                  if (!el.innerText.trim() && !el.querySelector('img,hr')) {
                    el.innerHTML = '';
                    setDescriptionHtml('');
                    return;
                  }
                  // IME 조합 중에 DOM을 건드리면 한글 조합이 깨지므로, 조합이 끝난 뒤 input에서 정규화한다.
                  if (event.nativeEvent.isComposing) return;
                  normalizeFontTags(el, lastFontSizePx.current);
                  setDescriptionHtml(el.innerHTML);
                }}
                onCompositionEnd={(event) => {
                  // 조합이 끝난 시점에 남은 font 태그를 span으로 바꾼다(캐럿 보존).
                  normalizeFontTags(event.currentTarget, lastFontSizePx.current);
                  setDescriptionHtml(event.currentTarget.innerHTML);
                }}
                contentEditable
                suppressContentEditableWarning
                role="textbox"
                aria-multiline="true"
                aria-label="상세정보 본문"
                data-placeholder="내용을 입력해주세요"
              />
            </EditorBox>
            <SpecList aria-label="본문 이미지 규격">
              <li>
                <b>본문 이미지</b> JPG · PNG · WebP 등 이미지 파일 — 긴 변 1920px 이하 WebP로 자동
                변환됩니다
              </li>
            </SpecList>
          </FieldBlock>
        </Fields>
      </Body>

      {shownError && <Error role="alert">{shownError}</Error>}
      <Actions>
        <CancelButton type="button" onClick={() => router.back()}>
          취소하기
        </CancelButton>
        <CancelButton type="button" onClick={openPreview}>
          미리보기
        </CancelButton>
        <PublishButton
          type="button"
          disabled={
            disabled || submitting || uploadingPoster || uploadingImage || uploadingAttachments
          }
          onClick={() => void submit()}
        >
          {submitting ? submittingLabel : submitLabel}
        </PublishButton>
      </Actions>
      {preview && <PostingPreviewModal data={preview} onClose={() => setPreview(null)} />}
      {pendingDraft && (
        <PostingDraftRestoreModal
          savedAt={pendingDraft.savedAt}
          onRestore={restorePendingDraft}
          onDiscard={discardPendingDraft}
        />
      )}
    </FormWrap>
  );
}

const Error = styled.p({ color: c.red, margin: 0, textAlign: 'center' });
// 업로드 직후에는 크롭된 썸네일을 같은 비율로 표시한다.
const PosterPreview = styled.img<{ cropped?: boolean }>(({ cropped }) => ({
  display: 'block',
  width: '100%',
  height: 'auto',
  ...(cropped ? { aspectRatio: `${POSTER_THUMBNAIL_ASPECT}`, objectFit: 'cover' } : {}),
}));

const FormWrap = styled.div({
  width: '100%',
  maxWidth: 1100,
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
});

const Body = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 60,
});

/* ---------- 파일 업로더 ---------- */
const UploadSection = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
});
// 업로드 영역 아래 파일 규격 안내 — 항목명(b)만 진하게 해 형식·용량을 빠르게 훑게 한다.
const SpecList = styled.ul({
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
  margin: 0,
  paddingLeft: 16,
  listStyle: 'disc',
  ...textStyle.caption,
  color: c.gray500,
  '& b': { fontWeight: 600, color: c.gray700, marginRight: 4 },
});
const TitleCount = styled.span({
  alignSelf: 'flex-end',
  ...textStyle.caption,
  color: c.gray500,
});
const FullWidthField = styled.div({
  width: '100%',
  '& > *': { width: '100% !important' },
});
// 공고 미리보기(PostingPreviewModal의 Cover)에서 썸네일이 보이는 크기(315px, 416:415)와 맞춘다.
const Uploader = styled('label', {
  shouldForwardProp: (prop) => prop !== 'hasPoster',
})<{ hasPoster: boolean }>(({ hasPoster }) => ({
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
  alignItems: 'center',
  gap: 4,
  width: 315,
  maxWidth: '100%',
  // 포스터가 있으면 이미지 비율이 높이를 정한다(수정 화면의 원본 포스터는 자르지 않는다).
  ...(hasPoster ? {} : { aspectRatio: `${POSTER_THUMBNAIL_ASPECT}` }),
  overflow: 'hidden',
  background: '#f8f8f8',
  border: `2px dashed ${c.lightBlue}`,
  borderRadius: 20,
  cursor: 'pointer',
}));
const UploadMark = styled.img({ width: 58, height: 36, objectFit: 'contain' });
const UploadText = styled.span({ ...textStyle.mInfoText, color: c.gray500 });

/* ---------- 제목 + 모집 역할 ---------- */
const TitleSection = styled.div({ display: 'flex', flexDirection: 'column', gap: 16 });
const TitleInput = styled.input({
  border: 0,
  outline: 'none',
  width: '100%',
  fontSize: mobileFontSize(40),
  fontWeight: 600,
  '::placeholder': { color: c.gray500 },
  '&[aria-invalid=true]': { borderBottom: `2px solid ${c.red}` },
});
const Roles = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  width: 760,
  maxWidth: '100%',
});
const RoleLabel = styled.span({
  ...textStyle.mInfoText,
  color: c.gray700,
  width: 64,
  flexShrink: 0,
});
const RoleRow = styled.div({ display: 'flex', alignItems: 'center', gap: 8 });

/* ---------- 입력 필드 ---------- */
const Fields = styled.div({ display: 'flex', flexDirection: 'column', gap: 20 });
const FieldBlock = styled.div<{ wide?: boolean }>(({ wide }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: wide ? 10 : 8,
}));
const FieldLabel = styled.span({
  fontSize: mobileFontSize(18),
  fontWeight: 400,
  letterSpacing: '-0.01em',
  color: c.gray900,
});
const LineInput = styled.input({
  width: '100%',
  height: 40,
  border: `0.5px solid ${c.gray300}`,
  borderRadius: 8,
  padding: '0 14px',
  '&:focus': { outline: 'none', borderColor: c.primary },
  '&[aria-invalid=true]': { borderColor: c.red },
});

/* ---------- 텍스트 에디터 ---------- */
const EditorBox = styled.div({
  border: '0.5px solid #e9ecef',
  borderRadius: 8,
  background: c.white,
  '&[aria-invalid=true]': { borderColor: c.red },
  // 툴팁이 박스 밖으로 나가도 잘리지 않게 overflow를 숨기지 않는다.
});
const MenuBar = styled.div({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  padding: 8,
  flexWrap: 'wrap',
});
const ToolGroup = styled('div', { shouldForwardProp: (prop) => prop !== 'borderless' })<{
  borderless?: boolean;
}>(({ borderless }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: borderless ? 6 : 2,
  padding: 2,
  border: borderless ? 0 : '1px solid #e9ecef',
  borderRadius: 4,
}));
const ToolDrop = styled.div({ display: 'flex' });
const RangeTilde = styled.span({ color: c.gray500, flexShrink: 0 });
const ScriptGlyph = styled.span({
  fontSize: mobileFontSize(13),
  fontWeight: 600,
  color: c.gray900,
});
const AttachList = styled.ul({
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  margin: 0,
  padding: 0,
  listStyle: 'none',
});
const AttachItem = styled.li({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 12,
  padding: '8px 12px',
  border: `1px solid ${c.gray200}`,
  borderRadius: 8,
  fontSize: mobileFontSize(14),
  '& button': { border: 0, background: 'none', color: c.red, cursor: 'pointer' },
});
const ContentsArea = styled.div({
  padding: '12px 16px 16px',
  outline: 'none',
  minHeight: 320,
  cursor: 'text',
  '& h1': { fontSize: mobileFontSize(24), fontWeight: 700, lineHeight: 1.25 },
  '& p': { fontSize: mobileFontSize(15), lineHeight: 1.6, marginTop: 10 },
  ...richContentStyles,
  '&:empty::before': { content: 'attr(data-placeholder)', color: c.gray300 },
});

/* ---------- 카테고리 / 주제 ---------- */
const TwoCol = styled.div({
  display: 'flex',
  gap: 20,
  alignItems: 'flex-start',
});
const Chips = styled.div({ display: 'flex', flexDirection: 'column', gap: 10 });
const TopicChips = styled.div({ display: 'flex', flexWrap: 'wrap', gap: 8 });
const ChipRow = styled.div({ display: 'flex', flexWrap: 'wrap', gap: 8 });
const Chip = styled.button<{ selected?: boolean }>(({ selected }) => ({
  padding: '8px 10px',
  borderRadius: 20,
  border: selected ? '1px solid transparent' : `1px solid ${c.gray300}`,
  background: selected ? c.primary : c.white,
  color: selected ? c.white : c.gray700,
  fontSize: mobileFontSize(12),
  fontWeight: selected ? 600 : 400,
  '&:hover': { borderColor: selected ? 'transparent' : c.primary },
}));

/* ---------- 라디오 ---------- */
const RadioColumn = styled.div({ display: 'flex', flexDirection: 'column', gap: 16 });
const RadioOption = styled.label({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  cursor: 'pointer',
  ...textStyle.bodySmall,
  color: c.gray900,
});
const RadioInput = styled.input({
  position: 'absolute',
  width: 1,
  height: 1,
  opacity: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
});
const RadioIcon = styled.img({ width: 16, height: 16, objectFit: 'contain', flexShrink: 0 });
const LinkInput = styled.input({
  width: '100%',
  height: 40,
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 8,
  padding: '0 14px',
  '&:focus': { outline: 'none', borderColor: c.primary },
  '&[aria-invalid=true]': { borderColor: c.red },
});

/* ---------- 문의연락처 ---------- */
const ContactInput = styled.input({
  width: '100%',
  height: 40,
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 8,
  padding: '0 14px',
  '&:focus': { outline: 'none', borderColor: c.primary },
});

/* ---------- 하단 버튼 ---------- */
const Actions = styled.div({
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  gap: 8,
});
const CancelButton = styled.button({
  width: 183,
  height: 37,
  border: `1px solid ${c.gray200}`,
  borderRadius: 6,
  background: c.white,
  color: c.gray900,
  ...textStyle.overline,
  '&:hover': { background: c.gray50 },
});
const PublishButton = styled.button({
  width: 183,
  height: 37,
  border: 0,
  borderRadius: 6,
  background: c.primary,
  color: c.white,
  ...textStyle.subtitle,
  '&:hover': { background: '#005ee0' },
});

function toLocalBoundary(value: string, endOfDay: boolean) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(
    year,
    month - 1,
    day,
    endOfDay ? 23 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 999 : 0,
  ).toISOString();
}
