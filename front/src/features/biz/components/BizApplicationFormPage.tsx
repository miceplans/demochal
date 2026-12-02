'use client';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { LoadingState } from '@/components/common/LoadingState';
import { useParams, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { generated } from '@semochal/api-client';
import styled from '@emotion/styled';
import { colors as c, mobileFontSize } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { PrimaryButton, FieldInput, useBizHref } from '@/components/biz/BizShell';
import { Icon, Toggle } from '@/components/common/Primitives';
import { clearFormDraft, readFormDraft, useFormDraftSaver } from '@/lib/form-draft';

function XIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      aria-hidden
    >
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  );
}

function GripIcon({ size = 24 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      height={size}
      viewBox="0 -960 960 960"
      width={size}
      fill="currentColor"
      aria-hidden
    >
      <path d="M360-175.39q-26.65 0-45.63-18.98-18.98-18.98-18.98-45.63 0-26.65 18.98-45.63 18.98-18.98 45.63-18.98 26.65 0 45.63 18.98 18.98 18.98 18.98 45.63 0 26.65-18.98 45.63-18.98 18.98-45.63 18.98Zm240 0q-26.65 0-45.63-18.98-18.98-18.98-18.98-45.63 0-26.65 18.98-45.63 18.98-18.98 45.63-18.98 26.65 0 45.63 18.98 18.98 18.98 18.98 45.63 0 26.65-18.98 45.63-18.98 18.98-45.63 18.98Zm-240-240q-26.65 0-45.63-18.98-18.98-18.98-18.98-45.63 0-26.65 18.98-45.63 18.98-18.98 45.63-18.98 26.65 0 45.63 18.98 18.98 18.98 18.98 45.63 0 26.65-18.98 45.63-18.98 18.98-45.63 18.98Zm240 0q-26.65 0-45.63-18.98-18.98-18.98-18.98-45.63 0-26.65 18.98-45.63 18.98-18.98 45.63-18.98 26.65 0 45.63 18.98 18.98 18.98 18.98 45.63 0 26.65-18.98 45.63-18.98 18.98-45.63 18.98Zm-240-240q-26.65 0-45.63-18.98-18.98-18.98-18.98-45.63 0-26.65 18.98-45.63 18.98-18.98 45.63-18.98 26.65 0 45.63 18.98 18.98 18.98 18.98 45.63 0 26.65-18.98 45.63-18.98 18.98-45.63 18.98Zm240 0q-26.65 0-45.63-18.98-18.98-18.98-18.98-45.63 0-26.65 18.98-45.63 18.98-18.98 45.63-18.98 26.65 0 45.63 18.98 18.98 18.98 18.98 45.63 0 26.65-18.98 45.63-18.98 18.98-45.63 18.98Z" />
    </svg>
  );
}
import { Dropdown, type DropdownOption } from '@/components/ui/Dropdown';
import { useToast } from '@/components/common/Toast';
import { blankQuestion, formatPeriod, isChoiceType } from './BizApplicationFormPage.logic';
import type { ChallengeDetail, Question, QuestionType } from './BizApplicationFormPage.logic';

const QUESTION_TYPES: DropdownOption[] = [
  { value: 'dropdown', label: '드롭다운' },
  { value: 'checkbox', label: '체크박스' },
  { value: 'radio', label: '객관식 질문' },
  { value: 'file', label: '파일 업로드' },
  { value: 'short', label: '단문형 질문' },
  { value: 'long', label: '장문형 질문' },
];
const QUESTION_TYPE_VALUES = QUESTION_TYPES.map((option) => option.value);

/** 초안 질문 배열 검증 — 저장된 JSON이 질문 모양이 아니면 복원하지 않는다. */
function isQuestionDraft(value: unknown): value is Question[] {
  if (!Array.isArray(value)) return false;
  return value.every((question) => {
    if (typeof question !== 'object' || question === null) return false;
    const q = question as Record<keyof Question, unknown>;
    return (
      typeof q.id === 'string' &&
      typeof q.title === 'string' &&
      typeof q.type === 'string' &&
      QUESTION_TYPE_VALUES.includes(q.type) &&
      Array.isArray(q.options) &&
      q.options.every((option) => typeof option === 'string') &&
      typeof q.required === 'boolean'
    );
  });
}

/** useFormDraftSaver를 조건에 따라 끄기 위한 래퍼 — 훅은 조건적으로 부를 수 없어 렌더링 여부로 제어한다. */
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

const Page = styled.div({
  width: '100%',
  maxWidth: 1200,
  display: 'flex',
  gap: 24,
  alignItems: 'flex-start',
});
const Main = styled.div({
  flex: '1 0 0',
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 24,
});
const TopBar = styled.div({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'flex-start',
  gap: 24,
});
const TitleCol = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  minWidth: 0,
  flex: 1,
});
const TitleInput = styled.input({
  border: 0,
  outline: 'none',
  width: '100%',
  fontSize: mobileFontSize(40),
  fontWeight: 600,
  color: c.gray900,
  '&::placeholder': { color: c.gray300 },
});
const MetaInput = styled.input({
  border: 0,
  outline: 'none',
  width: '100%',
  ...textStyle.finePrint,
  color: c.gray500,
});

const QuestionBlock = styled.div({
  position: 'relative',
  display: 'flex',
  gap: 8,
  paddingLeft: 40,
});
const DeleteQuestionButton = styled.button({
  position: 'absolute',
  left: 0,
  top: 4,
  width: 36,
  height: 36,
  border: 0,
  background: 'none',
  padding: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: c.gray500,
  cursor: 'pointer',
  '&:hover:not(:disabled)': { color: c.red },
  '&:disabled': { opacity: 0.3, cursor: 'not-allowed' },
});
const QuestionCard = styled.div({
  flex: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 20,
});
const QuestionHeader = styled.div({ display: 'flex', alignItems: 'center', gap: 12 });
const NumberBadge = styled.span<{ active?: boolean }>(({ active }) => ({
  flexShrink: 0,
  width: 30,
  height: 30,
  borderRadius: '50%',
  border: `0.5px solid ${c.primary}`,
  background: active ? c.primary : c.white,
  color: active ? c.white : c.primary,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontWeight: 600,
  fontSize: mobileFontSize(14),
}));
const QuestionTitleInput = styled.input({
  flex: 1,
  minWidth: 0,
  border: 0,
  outline: 'none',
  fontSize: mobileFontSize(24),
  fontWeight: 600,
  color: c.gray900,
  '&::placeholder': { color: c.gray500 },
});

const OptionsList = styled.div({ display: 'flex', flexDirection: 'column', gap: 8 });
const OptionRow = styled.div<{ dragging?: boolean }>(({ dragging }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  opacity: dragging ? 0.4 : 1,
}));
const DragHandle = styled.span({
  flexShrink: 0,
  width: 24,
  height: 24,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: c.gray300,
  cursor: 'grab',
  '&:hover': { color: c.gray500 },
  '&:active': { cursor: 'grabbing' },
});
const DeleteOptionButton = styled.button({
  flexShrink: 0,
  width: 24,
  height: 24,
  border: 0,
  background: 'none',
  padding: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: c.gray300,
  '&:hover:not(:disabled)': { color: c.red },
  '&:disabled': { opacity: 0.3, cursor: 'not-allowed' },
});
const AddOptionButton = styled.button({
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  alignSelf: 'flex-start',
  border: 0,
  background: 'none',
  padding: '4px 0',
  color: c.primary,
  ...textStyle.overline,
});

const PreviewInput = styled.input({
  height: 40,
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 8,
  padding: '0 14px',
  background: c.gray50,
  color: c.gray500,
});
const PreviewTextarea = styled.textarea({
  minHeight: 72,
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 8,
  padding: 14,
  background: c.gray50,
  color: c.gray500,
  resize: 'vertical',
  '&:disabled': { background: c.gray50, cursor: 'default' },
});
const PreviewUpload = styled.div({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '16px 10px',
  border: `1px dashed ${c.gray200}`,
  borderRadius: 8,
  color: c.gray900,
  ...textStyle.body,
});

const RequiredRow = styled.label({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  cursor: 'pointer',
});

const Toolbar = styled.aside({
  position: 'sticky',
  top: 100,
  flexShrink: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  padding: 12,
  borderRadius: 16,
  background: c.white,
  boxShadow: '0 4px 20px rgba(16,16,16,0.08)',
});
const ToolButton = styled.button({
  width: 40,
  height: 40,
  border: 0,
  borderRadius: 10,
  background: 'none',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: c.gray700,
  ...textStyle.overline,
  '&:hover:not(:disabled)': { background: c.gray50 },
  '&:disabled': { opacity: 0.35, cursor: 'not-allowed' },
});

const Message = styled.p({ ...textStyle.finePrint, color: c.gray500 });

export function BizApplicationFormPage() {
  const { id } = useParams<{ id: string }>();
  const challengeQuery = generated.useGetMyChallenge(id, { query: { enabled: Boolean(id) } });
  const challenge = challengeQuery.data?.status === 200 ? challengeQuery.data.data : undefined;

  if (challengeQuery.isPending) {
    return <LoadingState label="공고 정보를 불러오는 중입니다." />;
  }
  if (!challenge) {
    return (
      <Message>
        공고를 불러오지 못했습니다.{' '}
        <button type="button" onClick={() => void challengeQuery.refetch()}>
          다시 시도
        </button>
      </Message>
    );
  }

  // 공고 id가 바뀌면 편집 state를 초기화하기 위해 key로 에디터를 리셋한다(리뷰 #264-3).
  return <ApplicationFormEditor key={id} id={id} challenge={challenge} />;
}

function ApplicationFormEditor({ id, challenge }: { id: string; challenge: ChallengeDetail }) {
  const router = useRouter();
  const hrefOf = useBizHref();
  const toast = useToast();
  const queryClient = useQueryClient();
  const updateChallenge = generated.useUpdateChallenge();

  // 신청서 제목/안내문구는 서버에 저장할 필드가 없어(리뷰 #264-4) 공고 정보에서만
  // 파생해 읽기 전용으로 보여준다. 편집할 수 없게 onChange 없이 readOnly로 렌더링한다.
  const title = challenge.title ? `${challenge.title} 신청서` : '신청서';
  const meta = `접수 ${formatPeriod(challenge.startDate, challenge.endDate)}`.trim();
  const draftKey = `application-form:${id}`;
  // 공고의 신청서에서 파생한 초기 질문 — 손대지 않은 빌더가 초안을 남기지 않도록 baseline으로도 쓴다.
  const [initialQuestions] = useState<Question[]>(() =>
    challenge.applicationForm && challenge.applicationForm.length > 0
      ? challenge.applicationForm.map((q) => ({
          id: q.id,
          title: q.title,
          type: q.type,
          options: q.options ?? [],
          required: q.required,
        }))
      : [blankQuestion()],
  );
  // 초안이 있으면 마운트 뒤 effect에서 복원한다 — 렌더 중에 localStorage를 읽으면 서버 프리렌더(초안 없음)와
  // 클라이언트 hydration(초안 있음)이 어긋나 hydration mismatch가 난다.
  const [questions, setQuestions] = useState<Question[]>(initialQuestions);
  // 게시 성공 후에는 초안 저장기를 멈춰 지워진 초안이 디바운스 뒤 다시 저장되지 않게 한다.
  const [published, setPublished] = useState(false);
  // 초안 복원 effect가 끝나기 전에는 초안 저장기를 띄우지 않아 복원 전 값으로 초안을 덮지 않게 한다.
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    const draft = readFormDraft(draftKey, isQuestionDraft);
    // 마운트 1회 외부 저장소(localStorage) 동기화라 effect 안의 setState가 맞다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (draft) setQuestions(draft);
    setRestored(true);
  }, [draftKey]);

  const addQuestion = (type: QuestionType) => {
    setQuestions((qs) => [...qs, blankQuestion(type)]);
  };
  const removeQuestion = (id: string) => {
    setQuestions((qs) => (qs.length > 1 ? qs.filter((q) => q.id !== id) : qs));
  };
  const updateQuestion = (id: string, patch: Partial<Question>) => {
    setQuestions((qs) => qs.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  };
  const changeType = (id: string, type: QuestionType) => {
    setQuestions((qs) =>
      qs.map((q) =>
        q.id === id
          ? {
              ...q,
              type,
              options: isChoiceType(type) ? (q.options.length ? q.options : ['', '']) : q.options,
            }
          : q,
      ),
    );
  };
  const changeOption = (id: string, index: number) => (e: ChangeEvent<HTMLInputElement>) => {
    setQuestions((qs) =>
      qs.map((q) =>
        q.id === id
          ? { ...q, options: q.options.map((o, i) => (i === index ? e.target.value : o)) }
          : q,
      ),
    );
  };
  const addOption = (id: string) => {
    setQuestions((qs) => qs.map((q) => (q.id === id ? { ...q, options: [...q.options, ''] } : q)));
  };
  const removeOption = (id: string, index: number) => {
    setQuestions((qs) =>
      qs.map((q) => (q.id === id ? { ...q, options: q.options.filter((_, i) => i !== index) } : q)),
    );
  };
  const reorderOption = (id: string, from: number, to: number) => {
    if (from === to) return;
    setQuestions((qs) =>
      qs.map((q) => {
        if (q.id !== id) return q;
        const options = [...q.options];
        const [moved] = options.splice(from, 1);
        options.splice(to, 0, moved);
        return { ...q, options };
      }),
    );
  };

  // 드래그 중인 옵션의 위치({questionId, index})를 추적해 순서 변경과 시각 피드백에 쓴다.
  // 드롭 판정은 동기 ref로, 시각 피드백(opacity)만 state로 둔다.
  type DragOption = { questionId: string; index: number };
  const dragSource = useRef<DragOption | null>(null);
  const [dragOption, setDragOption] = useState<DragOption | null>(null);
  const endDrag = () => {
    dragSource.current = null;
    setDragOption(null);
  };

  const handlePublish = async () => {
    if (questions.some((q) => !q.title.trim())) {
      toast.error('모든 질문의 내용을 입력해주세요');
      return;
    }
    // 선택형 질문은 빈 옵션으로 게시할 수 없다(리뷰 #264-5).
    const emptyChoice = questions.find(
      (q) => isChoiceType(q.type) && q.options.some((option) => !option.trim()),
    );
    if (emptyChoice) {
      toast.error('선택형 질문의 모든 옵션을 입력해주세요');
      return;
    }
    try {
      await updateChallenge.mutateAsync({ id, data: { applicationForm: questions } });
    } catch {
      // 전역 MutationCache(providers.tsx)가 실패 토스트를 띄운다.
      return;
    }
    // 게시 성공 — 초안을 지우고 저장기를 멈춘다.
    setPublished(true);
    clearFormDraft(draftKey);
    await queryClient.invalidateQueries({ queryKey: generated.getGetMyChallengeQueryKey(id) });
    toast.success('신청서가 게시되었습니다');
    router.push(hrefOf(`/postings/${id}`));
  };

  return (
    <Page>
      {restored && !published ? (
        <DraftSaver draftKey={draftKey} value={questions} baseline={initialQuestions} />
      ) : null}
      <Main>
        <TopBar>
          <TitleCol>
            <TitleInput value={title} readOnly aria-label="신청서 제목" />
            <MetaInput value={meta} readOnly aria-label="신청서 안내문구" />
          </TitleCol>
          <PrimaryButton
            style={{ height: 37, flexShrink: 0 }}
            onClick={() => void handlePublish()}
            disabled={updateChallenge.isPending}
          >
            {updateChallenge.isPending ? '게시 중…' : '신청서 게시'}
          </PrimaryButton>
        </TopBar>

        {questions.map((q, qi) => (
          <QuestionBlock key={q.id}>
            <DeleteQuestionButton
              type="button"
              disabled={questions.length <= 1}
              onClick={() => removeQuestion(q.id)}
              aria-label={`질문 ${qi + 1} 삭제`}
            >
              <XIcon size={24} />
            </DeleteQuestionButton>
            <QuestionCard>
              <QuestionHeader>
                <NumberBadge aria-hidden active={q.title.trim().length > 0}>
                  {qi + 1}
                </NumberBadge>
                <QuestionTitleInput
                  value={q.title}
                  onChange={(e) => updateQuestion(q.id, { title: e.target.value })}
                  placeholder="질문을 작성해주세요."
                  aria-label={`질문 ${qi + 1} 내용`}
                />
                <Dropdown
                  options={QUESTION_TYPES}
                  value={q.type}
                  width={181}
                  aria-label={`질문 ${qi + 1} 유형`}
                  onChange={(value) => changeType(q.id, value as QuestionType)}
                />
              </QuestionHeader>

              {isChoiceType(q.type) && (
                <OptionsList>
                  {q.options.map((opt, oi) => (
                    <OptionRow
                      key={oi}
                      dragging={dragOption?.questionId === q.id && dragOption.index === oi}
                      onDragOver={(e) => {
                        if (dragSource.current?.questionId !== q.id) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (!dragSource.current || dragSource.current.questionId !== q.id) return;
                        reorderOption(q.id, dragSource.current.index, oi);
                        endDrag();
                      }}
                    >
                      <DragHandle
                        title="드래그해 옵션 순서를 바꾸세요"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', String(oi));
                          e.dataTransfer.effectAllowed = 'move';
                          // dragstart 중 드래그 요소의 className이 바뀌면 Chrome이 드래그를 즉시 취소하므로
                          // 상태 갱신(opacity 피드백)은 드래그가 시작된 다음 틱으로 미룬다.
                          dragSource.current = { questionId: q.id, index: oi };
                          setTimeout(() => setDragOption(dragSource.current), 0);
                        }}
                        onDragEnd={endDrag}
                      >
                        <GripIcon />
                      </DragHandle>
                      <FieldInput
                        style={{ flex: 1 }}
                        value={opt}
                        onChange={changeOption(q.id, oi)}
                        placeholder="옵션을 입력해주세요"
                        aria-label={`질문 ${qi + 1} 옵션 ${oi + 1}`}
                      />
                      <DeleteOptionButton
                        type="button"
                        disabled={q.options.length <= 1}
                        onClick={() => removeOption(q.id, oi)}
                        aria-label={`옵션 ${oi + 1} 삭제`}
                      >
                        <XIcon size={16} />
                      </DeleteOptionButton>
                    </OptionRow>
                  ))}
                  <AddOptionButton type="button" onClick={() => addOption(q.id)}>
                    <Icon name="imgAddSlotIc" size={16} alt="" />
                    옵션 추가
                  </AddOptionButton>
                </OptionsList>
              )}
              {q.type === 'short' && (
                <PreviewInput disabled placeholder="단답형 텍스트" aria-hidden />
              )}
              {q.type === 'long' && (
                <PreviewTextarea disabled placeholder="장문형 텍스트" aria-hidden />
              )}
              {q.type === 'file' && (
                <PreviewUpload aria-hidden>
                  <Icon src="/assets/icons/upload-folder.svg" width={26} height={19} />
                  파일을 업로드해 주세요
                </PreviewUpload>
              )}

              <RequiredRow>
                <Toggle
                  label={`질문 ${qi + 1} 필수 여부`}
                  checked={q.required}
                  onChange={() => updateQuestion(q.id, { required: !q.required })}
                />
                <span style={textStyle.overline}>필수 질문</span>
              </RequiredRow>
            </QuestionCard>
          </QuestionBlock>
        ))}
      </Main>

      <Toolbar aria-label="질문 추가 도구">
        <ToolButton type="button" title="질문 추가" onClick={() => addQuestion('radio')}>
          <Icon src="/assets/icons/add-circle.svg" size={20} alt="질문 추가" />
        </ToolButton>
        <ToolButton type="button" title="링크 필드 추가" onClick={() => addQuestion('short')}>
          <Icon src="/assets/icons/toolbar-link.svg" size={20} alt="링크 필드 추가" />
        </ToolButton>
        {/* TODO: "AI로 질문 만들기" 버튼은 생성 API가 생기면 다시 노출한다. */}
        <ToolButton type="button" title="파일 업로드 질문 추가" onClick={() => addQuestion('file')}>
          <Icon src="/assets/icons/toolbar-file.svg" size={20} alt="파일 업로드 질문 추가" />
        </ToolButton>
        <ToolButton type="button" title="설명 텍스트 추가" onClick={() => addQuestion('long')}>
          <Icon src="/assets/icons/toolbar-layout.svg" size={20} alt="설명 텍스트 추가" />
        </ToolButton>
        <ToolButton type="button" title="이미지 첨부 질문 추가" onClick={() => addQuestion('file')}>
          <Icon src="/assets/icons/toolbar-image.svg" size={20} alt="이미지 첨부 질문 추가" />
        </ToolButton>
      </Toolbar>
    </Page>
  );
}
