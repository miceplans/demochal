'use client';

import styled from '@emotion/styled';
import { Modal } from '@/components/common/Feedback';
import { Button } from '@/components/common/Primitives';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';

function formatSavedAt(savedAt: number): string {
  return new Date(savedAt).toLocaleString('ko-KR', {
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// 공고 작성/수정 진입 시 자동 저장된 임시 저장본이 있으면 불러올지 묻는다.
// 둘 중 하나를 고르기 전에는 닫히지 않는다 — 선택 전 자동 저장이 임시 저장본을 덮지 않게 하기 위함.
export function PostingDraftRestoreModal({
  savedAt,
  onRestore,
  onDiscard,
}: {
  savedAt: number;
  onRestore: () => void;
  onDiscard: () => void;
}) {
  if (typeof document === 'undefined') return null;
  return (
    <Modal
      open
      title="임시 저장된 공고가 있어요"
      onClose={onDiscard}
      width={427}
      dismissible={false}
    >
      <Desc id="posting-draft-desc">
        {formatSavedAt(savedAt)}에 자동 저장된 내용을 불러올까요?
        <br />
        불러오지 않으면 임시 저장본은 삭제돼요.
      </Desc>
      <Actions>
        <Button tone="plain" type="button" onClick={onDiscard}>
          불러오지 않기
        </Button>
        <Button type="button" onClick={onRestore} autoFocus>
          불러오기
        </Button>
      </Actions>
    </Modal>
  );
}

const Desc = styled.p({ margin: 0, color: c.gray700, ...textStyle.body });
const Actions = styled.div({ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 15 });
