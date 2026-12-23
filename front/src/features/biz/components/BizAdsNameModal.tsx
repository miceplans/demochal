'use client';

import styled from '@emotion/styled';
import { Modal } from '@/components/common/Feedback';
import { Input, Button } from '@/components/common/Primitives';
import type { BizAdsController } from './useBizAdsController';

// 광고명·링크 입력 모달: 이미지 업로드 뒤 광고 정보를 받아 등록/결제 단계로 넘긴다.
export function BizAdsNameModal({ controller }: { controller: BizAdsController }) {
  const {
    nameModalPlacement,
    setNameModalPlacement,
    adName,
    setAdName,
    adLink,
    setAdLink,
    submitting,
    submitContent,
    uploadedImages,
    contentAd,
  } = controller;
  if (!nameModalPlacement || typeof document === 'undefined') return null;
  const image = uploadedImages[nameModalPlacement] ?? contentAd?.imageUrl;
  return (
    <Modal open title="광고명" onClose={() => setNameModalPlacement(null)} width={720}>
      {image && <Preview src={image} alt="" />}
      <NameFields>
        <Input
          value={adName}
          onChange={(event) => setAdName(event.target.value)}
          placeholder="광고명을 입력해주세요"
          aria-label="광고명"
          maxLength={30}
          autoFocus
        />
        <Input
          value={adLink}
          onChange={(event) => setAdLink(event.target.value)}
          placeholder="https:// 광고 클릭 시 이동할 링크 (선택)"
          aria-label="광고 링크"
          inputMode="url"
        />
      </NameFields>
      <PopupActions>
        <Button tone="plain" type="button" onClick={() => setNameModalPlacement(null)}>
          취소
        </Button>
        <Button
          type="button"
          disabled={!adName.trim() || submitting}
          onClick={() => void submitContent(nameModalPlacement)}
        >
          등록하기
        </Button>
      </PopupActions>
    </Modal>
  );
}

const Preview = styled.img({
  display: 'block',
  width: '100%',
  maxHeight: 240,
  borderRadius: 8,
  objectFit: 'contain',
});
const NameFields = styled.div({ display: 'flex', flexDirection: 'column', gap: 8 });
const PopupActions = styled.div({ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 15 });
