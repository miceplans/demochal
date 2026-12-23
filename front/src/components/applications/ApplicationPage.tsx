'use client';

import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import styled from '@emotion/styled';
import { UserShell, FormContent } from '@/components/common/UserShell';
import { ApplicationConsentCheck } from '@/components/legal/ApplicationConsentCheck';
import { PaymentConsentCheck } from '@/components/legal/PaymentConsentCheck';
import { FeePaymentNotice, hasDirectFeePayment } from '@/components/contests/FeePaymentNotice';
import { Button } from '@/components/common/Primitives';
import { useToast } from '@/components/common/Toast';
import { apiErrorMessage } from '@/lib/api-error';
import { clearFormDraft, readFormDraft, writeFormDraft } from '@/lib/form-draft';
import { requestTossPayment } from '@/lib/payments';
import {
  PAYMENTS_DISABLED_DESCRIPTION,
  PAYMENTS_DISABLED_TITLE,
  PAYMENTS_ENABLED,
} from '@/lib/payments-gate';
import { generated } from '@semochal/api-client';
import { colors as c, mobile, mobileFontSize } from '@/styles/design';
import { ApplicationQuestions, isAnswerValid, type Answers } from './ApplicationQuestions';
import { invalidFileIdsOf, withoutFileIds } from './ApplicationPage.logic';

const Form = styled(FormContent)({
  gap: 60,
  minHeight: 724,
  [mobile]: { gap: 28, minHeight: 'calc(100dvh - 44px)', padding: '20px 16px 32px' },
});
const FormTitle = styled.h1({
  display: 'flex',
  alignItems: 'center',
  gap: 14,
  color: c.gray900,
  fontSize: mobileFontSize(40),
  fontWeight: 600,
  minWidth: 0,
  lineHeight: 1.3,
  letterSpacing: '-0.02em',
  '@media (max-width: 900px)': { fontSize: mobileFontSize(32) },
  [mobile]: { gap: 8, fontSize: mobileFontSize(20), letterSpacing: 0 },
});
const Content = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 60,
  [mobile]: { gap: 28 },
});
// 결제 동의 체크와 제출 버튼을 한 덩어리로 오른쪽(모바일은 하단)에 둔다.
const SubmitArea = styled.div({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-end',
  gap: 16,
  [mobile]: { alignItems: 'stretch', gap: 12, marginTop: 'auto' },
});
const Actions = styled.div({
  display: 'flex',
  width: 298,
  maxWidth: '100%',
  alignSelf: 'flex-end',
  gap: 20,
  [mobile]: { width: '100%', alignSelf: 'stretch', gap: 10, marginTop: 'auto' },
});
const ActionButton = styled(Button)({
  flex: 1,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  minHeight: 37,
  padding: '10px 12px',
  borderRadius: 6,
  fontSize: mobileFontSize(12),
  [mobile]: { minHeight: 52, borderRadius: 12, fontSize: mobileFontSize(15) },
});
// 제출/업로드 중임을 텍스트 교체만이 아니라 스피너로도 보여준다.
const Spinner = styled.span({
  width: 13,
  height: 13,
  flexShrink: 0,
  borderRadius: '50%',
  border: `2px solid ${c.gray50}`,
  borderTopColor: c.white,
  animation: 'semo-spin 0.7s linear infinite',
  '@keyframes semo-spin': { to: { transform: 'rotate(360deg)' } },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
});
export function ApplicationPage() {
  // useSearchParams는 Suspense 경계가 필요해(정적 프리렌더) 폼을 안쪽 컴포넌트로 감싼다.
  return (
    <Suspense fallback={null}>
      <ApplicationFormRoute />
    </Suspense>
  );
}

const APPLICATION_DRAFT_STORAGE = { storage: 'session' } as const;

function isAnswersDraft(value: unknown): value is Answers {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.values(value).every(
    (answer) =>
      typeof answer === 'string' ||
      (Array.isArray(answer) && answer.every((item) => typeof item === 'string')),
  );
}

function ApplicationFormRoute() {
  const challengeId = useSearchParams().get('challenge');
  return <ApplicationForm key={challengeId ?? 'generic'} challengeId={challengeId} />;
}

function ApplicationForm({ challengeId }: { challengeId: string | null }) {
  // 지원서 답변에는 개인정보가 들어갈 수 있어 localStorage가 아닌 sessionStorage에 챌린지별로 둔다
  // (탭을 닫으면 사라지고, 로그아웃 시 clearAllFormDrafts로 지워진다).
  const draftKey = `application-new:${challengeId ?? 'generic'}`;
  const save = (value: Answers) => writeFormDraft(draftKey, value, APPLICATION_DRAFT_STORAGE);
  const clearApplication = () => clearFormDraft(draftKey, APPLICATION_DRAFT_STORAGE);
  const toast = useToast();
  const router = useRouter();
  // /applications/new?challenge=<uuid> — 챌린지 상세의 "참가 신청하기" 링크로만 들어온다.
  const challengeQuery = generated.useGetChallenge(challengeId ?? '', {
    query: { enabled: Boolean(challengeId) },
  });
  const challenge = challengeQuery.data?.status === 200 ? challengeQuery.data.data : undefined;
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [answers, setAnswers] = useState<Answers>({});
  // 세모챌에서 결제하는 유료 챌린지만 결제 전에 주문 내용 확인·결제 동의를 받는다.
  // 계좌 이체·자체 결제 링크 공고는 신청만 받고 납부 안내를 보여준다(결제는 주최 측과 직접).
  const directFee = hasDirectFeePayment(challenge);
  const paid =
    (challenge?.price ?? 0) > 0 && (challenge?.feePaymentMethod ?? 'semochall') === 'semochall';
  const [paymentAgreed, setPaymentAgreed] = useState(false);
  // 지원서는 주최 기관회원에게 제공되므로 제출 전에 제3자 제공 동의를 받는다(실제 신청 흐름만).
  const [thirdPartyAgreed, setThirdPartyAgreed] = useState(false);
  const needsThirdPartyConsent = Boolean(challengeId);
  const recipient = challenge?.organizer || challenge?.host || '챌린지 주최 기관';
  // 초안 복원은 마운트 뒤 effect에서 한 번만 — 렌더 중에 저장소를 읽으면 서버 프리렌더(초안 없음)와
  // 하이드레이션 결과가 어긋난다. 마운트 1회 외부 저장소 동기화라 effect 안의 setState가 맞다.
  useEffect(() => {
    const restored = readFormDraft(draftKey, isAnswersDraft, APPLICATION_DRAFT_STORAGE);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (restored) setAnswers(restored);
  }, [draftKey]);
  // 사용자가 직접 고치기 전에는 자동 저장하지 않는다 — 마운트만으로 다른 챌린지의 초안을
  // 빈 폼으로 덮어쓰는 일을 막기 위해서다.
  const dirtyRef = useRef(false);
  const questions = challenge?.applicationForm ?? [];
  const changeAnswer = (id: string, value: string | string[]) => {
    dirtyRef.current = true;
    setAnswers((current) => ({ ...current, [id]: value }));
  };
  // 입력이 멈추면 초안을 자동 저장한다(수동 임시저장 버튼과 별개로 새로고침·이탈 대비).
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!dirtyRef.current) return;
      writeFormDraft(draftKey, answers, APPLICATION_DRAFT_STORAGE);
    }, 500);
    return () => clearTimeout(timer);
  }, [answers, draftKey]);
  const saveDraft = () => {
    save(answers);
    toast.success('임시저장했어요');
  };

  // /applications/new?challenge=<uuid> 진입 시에만 실제 신청·결제 흐름으로 동작한다(챌린지 상세 등에서 링크).
  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || uploading) return;
    if (challengeId && (!challenge || challengeQuery.isError)) {
      toast.error('공고 정보를 불러온 뒤 다시 제출해 주세요.');
      return;
    }
    const invalid = questions.find((question) => !isAnswerValid(question, answers[question.id]));
    if (invalid) {
      toast.error(`“${invalid.title}” 답변을 확인해 주세요.`);
      return;
    }
    if (needsThirdPartyConsent && !thirdPartyAgreed) {
      toast.error('개인정보 제3자 제공에 동의해 주세요.');
      return;
    }
    if (paid && !paymentAgreed) {
      toast.error('주문 내용을 확인하고 결제에 동의해 주세요.');
      return;
    }
    save(answers);
    if (!challengeId) {
      // 목업 카탈로그 화면에서는 진입 링크에 챌린지 UUID가 없다 — 이 경우 저장만 하고
      // 실제 신청·결제 흐름은 챌린지 신청 링크(/applications/new?challenge=<uuid>) 경로로만
      // 진행된다는 것을 명시한다(신청 완료처럼 보이면 안 된다).
      toast.error(
        '이 화면에서는 임시저장만 돼요',
        '실제 신청은 챌린지의 참가 신청하기를 이용해주세요',
      );
      return;
    }
    setSubmitting(true);
    // 결제창 진입 실패·예외 시 서버에 만든 pending 주문을 정리해 미결제 주문이 남지 않게 한다.
    let pendingOrderId: string | null = null;
    const cancelPendingOrder = async () => {
      if (!pendingOrderId) return;
      const orderId = pendingOrderId;
      pendingOrderId = null;
      await generated.cancelOrder(orderId).catch(() => {});
    };
    try {
      const response = await generated.applyChallenge({
        challengeId,
        thirdPartyConsent: true,
        formAnswers: questions
          .filter((question) => answers[question.id] !== undefined)
          .map((question) => ({ questionId: question.id, value: answers[question.id]! })),
      });
      if (response.status !== 201) throw new Error('Application rejected');
      const result = response.data;
      // 신청이 서버에 생성됐으므로 초안은 지운다(묣료·유료 공통). 실패 시에는 지우지 않는다.
      dirtyRef.current = false;
      clearApplication();
      // 무료 챌린지(price 0)는 결제 없이 완료. 유료는 서버가 만든 pending 주문으로 토스 결제창을 연다.
      if (!result.order) {
        toast.success(
          '신청이 완료됐어요',
          directFee ? '안내된 방법으로 참가비를 납부해 주세요' : undefined,
        );
        router.push('/my/applications');
        return;
      }
      pendingOrderId = result.order.id;
      if (!PAYMENTS_ENABLED) {
        await cancelPendingOrder();
        toast.error(PAYMENTS_DISABLED_TITLE, PAYMENTS_DISABLED_DESCRIPTION);
        return;
      }
      const started = await requestTossPayment({
        orderId: result.order.id,
        amount: result.order.amount,
        orderName: result.order.name,
      });
      if (!started) {
        await cancelPendingOrder();
        toast.error('결제를 시작할 수 없어요', 'NEXT_PUBLIC_TOSS_CLIENT_KEY가 설정되지 않았어요');
      }
    } catch (error) {
      await cancelPendingOrder();
      // 초안에 남은 무효 첨부파일은 답변에서 걷어내야 같은 400이 반복되지 않는다.
      const invalidFileIds = invalidFileIdsOf(error);
      if (invalidFileIds.length > 0) {
        const cleaned = withoutFileIds(answers, invalidFileIds);
        setAnswers(cleaned);
        save(cleaned);
        toast.error('첨부파일을 다시 올려주세요', apiErrorMessage(error, ''));
      } else {
        toast.error('신청에 실패했어요', apiErrorMessage(error, '잠시 후 다시 시도해주세요'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <UserShell
      title="지원서 작성"
      back={challengeId ? `/contests/${encodeURIComponent(challengeId)}` : '/explore'}
      footer={false}
    >
      <Form onSubmit={handleSubmit}>
        <Content>
          <FormTitle>{challenge?.title ? `${challenge.title} 신청서` : '챌린지 신청서'}</FormTitle>
          <ApplicationQuestions
            questions={questions}
            answers={answers}
            onChange={changeAnswer}
            onUploading={setUploading}
            disabled={submitting || uploading}
          />
          {challengeId && challengeQuery.isError && (
            <p role="alert">
              공고 정보를 불러오지 못했습니다.{' '}
              <Button
                tone="plain"
                small
                type="button"
                onClick={() => void challengeQuery.refetch()}
              >
                다시 시도
              </Button>
            </p>
          )}
        </Content>
        <SubmitArea>
          {needsThirdPartyConsent && (
            <ApplicationConsentCheck
              recipient={recipient}
              checked={thirdPartyAgreed}
              onChange={setThirdPartyAgreed}
            />
          )}
          {directFee && <FeePaymentNotice challenge={challenge} />}
          {paid && (
            <PaymentConsentCheck
              checked={paymentAgreed}
              onChange={setPaymentAgreed}
              refundHref="/refund-policy"
            />
          )}
          <Actions>
            <ActionButton type="button" tone="plain" onClick={saveDraft}>
              임시저장
            </ActionButton>
            <ActionButton
              type="submit"
              disabled={
                submitting ||
                uploading ||
                Boolean(challengeId && !challenge) ||
                (needsThirdPartyConsent && !thirdPartyAgreed) ||
                (paid && !paymentAgreed)
              }
            >
              {submitting || uploading ? (
                <Spinner aria-hidden="true" data-component="submit-spinner" />
              ) : null}
              {uploading ? '첨부파일 업로드 중…' : submitting ? '처리 중…' : '제출'}
            </ActionButton>
          </Actions>
        </SubmitArea>
      </Form>
    </UserShell>
  );
}
