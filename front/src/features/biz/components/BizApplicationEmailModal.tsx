'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import styled from '@emotion/styled';
import { generated, type Application } from '@semochal/api-client';
import { OutlineButton, PrimaryButton } from '@/components/biz/BizShell';
import { Segments } from '@/components/biz/BizUi';
import { useToast } from '@/components/common/Toast';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import {
  EMAIL_TEMPLATES,
  MAX_EMAIL_RECIPIENTS,
  RESULT_LABEL,
  applicationResult,
  fillTemplate,
  inGroup,
  needsEmail,
  type RecipientGroup,
} from './BizApplicationEmailModal.logic';

const GROUPS: { value: RecipientGroup; label: string }[] = [
  { value: 'pass', label: '합격' },
  { value: 'fail', label: '불합격' },
  { value: 'undecided', label: '미정' },
  { value: 'all', label: '전체' },
];
const defaultSelection = (rows: Application[], group: RecipientGroup) =>
  new Set(rows.filter((row) => inGroup(row, group) && needsEmail(row)).map((row) => row.id));

/** 접수가 끝난 행사의 지원자에게 결과 메일을 쓴다. 작성 → 미리보기 확인 → 발송 순서로 진행한다. */
export function BizApplicationEmailModal({
  challengeId,
  challengeTitle,
  rows,
  onClose,
  onSent,
}: {
  challengeId: string;
  challengeTitle: string;
  rows: Application[];
  onClose: () => void;
  onSent: () => void;
}) {
  const toast = useToast();
  const [group, setGroup] = useState<RecipientGroup>('pass');
  const [selectedIds, setSelectedIds] = useState(() => defaultSelection(rows, 'pass'));
  const [subject, setSubject] = useState(EMAIL_TEMPLATES.pass.subject);
  const [body, setBody] = useState(EMAIL_TEMPLATES.pass.body);
  const [publishResult, setPublishResult] = useState(true);
  // 미리보기로 넘어갈 때 만든다. 발송 실패 후 그대로 다시 눌러도 같은 ID라 중복 발송되지 않는다.
  const [requestId, setRequestId] = useState<string | null>(null);
  const sendMutation = generated.useSendApplicationEmails();

  const candidates = rows.filter((row) => inGroup(row, group));
  const recipients = candidates.filter((row) => selectedIds.has(row.id));
  const hasUndecided = recipients.some((row) => applicationResult(row) === 'undecided');
  const hasDecided = recipients.some((row) => applicationResult(row) !== 'undecided');
  const error =
    recipients.length > MAX_EMAIL_RECIPIENTS
      ? `한 번에 ${MAX_EMAIL_RECIPIENTS.toLocaleString()}명까지 보낼 수 있습니다.`
      : hasUndecided && `${subject}${body}`.includes('{결과}')
        ? '미정인 지원자가 있어 {결과}를 쓸 수 없습니다.'
        : null;
  const canPreview = recipients.length > 0 && !!subject.trim() && !!body.trim() && !error;

  const changeGroup = (next: RecipientGroup) => {
    // 직접 고친 문구는 대상을 바꿔도 지우지 않는다.
    const template = EMAIL_TEMPLATES[group];
    if (subject === template.subject && body === template.body) {
      setSubject(EMAIL_TEMPLATES[next].subject);
      setBody(EMAIL_TEMPLATES[next].body);
    }
    setGroup(next);
    setSelectedIds(defaultSelection(rows, next));
  };
  const toggle = (id: string) =>
    setSelectedIds((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const allSelected = candidates.length > 0 && recipients.length === candidates.length;

  const send = async () => {
    if (!requestId) return;
    try {
      await sendMutation.mutateAsync({
        data: {
          challengeId,
          applicationIds: recipients.map((row) => row.id),
          subject: subject.trim(),
          body: body.trim(),
          publishResult: publishResult && hasDecided,
          requestId,
        },
      });
      toast.success(`${recipients.length.toLocaleString()}명에게 메일을 보내고 있습니다.`);
      onSent();
    } catch {
      // 전역 MutationCache onError 토스트가 실패를 알린다.
    }
  };

  const sample = recipients[0];
  return createPortal(
    <Backdrop>
      <Panel role="dialog" aria-modal="true" aria-labelledby="application-email-title">
        <Heading id="application-email-title">
          {requestId ? '보내기 전 확인' : '결과 메일 보내기'}
        </Heading>
        {requestId && sample ? (
          <Scroll>
            <Muted>
              받는 사람 {recipients.length.toLocaleString()}명 ·{' '}
              {sample.applicantName?.trim() || '지원자'}님이 받는 내용입니다.
            </Muted>
            <Preview>
              <strong>{fillTemplate(subject.trim(), sample, challengeTitle)}</strong>
              <p>{fillTemplate(body.trim(), sample, challengeTitle)}</p>
            </Preview>
            {publishResult && hasDecided && (
              <Muted>보내는 즉시 지원자의 지원현황에도 합격·불합격이 표시됩니다.</Muted>
            )}
            <Muted>보낸 메일은 취소할 수 없습니다.</Muted>
          </Scroll>
        ) : (
          <Scroll>
            <FieldBlock>
              <Label>받는 사람</Label>
              <Segments
                label="받는 사람 구분"
                value={group}
                onChange={changeGroup}
                options={GROUPS.map(({ value, label }) => ({
                  value,
                  label: `${label} ${rows.filter((row) => inGroup(row, value)).length.toLocaleString()}`,
                }))}
              />
              <Recipients>
                {candidates.length === 0 && <Muted>해당하는 지원자가 없습니다.</Muted>}
                {candidates.length > 0 && (
                  <CheckRow>
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={() =>
                        setSelectedIds(new Set(allSelected ? [] : candidates.map((row) => row.id)))
                      }
                    />
                    <span>
                      모두 선택 ({recipients.length.toLocaleString()}/
                      {candidates.length.toLocaleString()})
                    </span>
                  </CheckRow>
                )}
                {candidates.map((row) => (
                  <CheckRow key={row.id}>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(row.id)}
                      onChange={() => toggle(row.id)}
                    />
                    <span>{row.applicantName || '—'}</span>
                    <Muted as="span">
                      {RESULT_LABEL[applicationResult(row)]}
                      {!needsEmail(row) && ' · 이미 보냄'}
                    </Muted>
                  </CheckRow>
                ))}
              </Recipients>
            </FieldBlock>
            <FieldBlock as="label">
              <Label>제목</Label>
              <Input
                value={subject}
                maxLength={150}
                onChange={(event) => setSubject(event.target.value)}
              />
            </FieldBlock>
            <FieldBlock as="label">
              <Label>내용</Label>
              <TextArea
                value={body}
                maxLength={5000}
                rows={9}
                onChange={(event) => setBody(event.target.value)}
              />
            </FieldBlock>
            <Muted>{'{이름}, {행사명}, {결과}를 쓰면 지원자마다 알맞은 내용으로 바뀝니다.'}</Muted>
            <CheckRow>
              <input
                type="checkbox"
                checked={publishResult}
                onChange={(event) => setPublishResult(event.target.checked)}
              />
              <span>지원자의 지원현황에도 합격·불합격 표시하기</span>
            </CheckRow>
            {error && <ErrorText role="alert">{error}</ErrorText>}
          </Scroll>
        )}
        <Actions>
          {requestId ? (
            <>
              <OutlineButton
                type="button"
                disabled={sendMutation.isPending}
                onClick={() => setRequestId(null)}
              >
                수정하기
              </OutlineButton>
              <PrimaryButton
                type="button"
                disabled={sendMutation.isPending}
                onClick={() => void send()}
              >
                {sendMutation.isPending
                  ? '보내는 중'
                  : `${recipients.length.toLocaleString()}명에게 보내기`}
              </PrimaryButton>
            </>
          ) : (
            <>
              <OutlineButton type="button" onClick={onClose}>
                취소
              </OutlineButton>
              <PrimaryButton
                type="button"
                disabled={!canPreview}
                onClick={() => setRequestId(crypto.randomUUID())}
              >
                미리보기
              </PrimaryButton>
            </>
          )}
        </Actions>
      </Panel>
    </Backdrop>,
    document.body,
  );
}

const Backdrop = styled.div({
  position: 'fixed',
  inset: 0,
  zIndex: 100,
  display: 'grid',
  placeItems: 'center',
  padding: 16,
  background: c.overlayDim,
});
const Panel = styled.div({
  width: '100%',
  maxWidth: 600,
  maxHeight: 'calc(100dvh - 32px)',
  display: 'flex',
  flexDirection: 'column',
  gap: 20,
  padding: 24,
  borderRadius: 16,
  background: c.white,
});
const Heading = styled.h2({ margin: 0, ...textStyle.h1_2, color: c.gray900 });
const Scroll = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  minHeight: 0,
  overflowY: 'auto',
});
const FieldBlock = styled.div({ display: 'flex', flexDirection: 'column', gap: 8 });
const Label = styled.span({ ...textStyle.subtitle, color: c.gray900 });
const Muted = styled.p({ margin: 0, ...textStyle.caption, color: c.gray700 });
const Recipients = styled.div({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  maxHeight: 180,
  overflowY: 'auto',
  padding: 12,
  borderRadius: 8,
  background: c.gray100,
});
const CheckRow = styled.label({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  ...textStyle.bodySmall,
  color: c.gray900,
  cursor: 'pointer',
});
const Input = styled.input({
  width: '100%',
  height: 44,
  padding: '0 14px',
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 8,
  background: c.white,
  color: c.gray900,
  ...textStyle.body,
  '&:focus': { outline: 'none', borderColor: c.primary },
});
const TextArea = styled.textarea({
  width: '100%',
  padding: 14,
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 8,
  background: c.white,
  color: c.gray900,
  resize: 'vertical',
  ...textStyle.body,
  '&:focus': { outline: 'none', borderColor: c.primary },
});
const Preview = styled.div({
  padding: 20,
  borderRadius: 12,
  background: c.gray100,
  color: c.gray900,
  overflowWrap: 'anywhere',
  ...textStyle.body,
  '& p': { margin: '12px 0 0', whiteSpace: 'pre-wrap' },
});
const ErrorText = styled.p({ margin: 0, ...textStyle.caption, color: c.red });
const Actions = styled.div({ display: 'flex', justifyContent: 'flex-end', gap: 8 });
