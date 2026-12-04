'use client';

import { useEffect, useState } from 'react';
import styled from '@emotion/styled';
import { Icon } from '@/components/common/Primitives';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';

export function formatFileSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

function fileExtension(name: string) {
  const dot = name.lastIndexOf('.');
  return dot > 0
    ? name
        .slice(dot + 1)
        .slice(0, 4)
        .toUpperCase()
    : 'FILE';
}

export type AttachedFileItem = {
  key: string;
  name: string;
  size?: number;
  /** 업로드 전 File이 있으면 이미지 썸네일을 보여준다. */
  file?: File;
};

// 이미지 파일은 미리보기 썸네일, 그 밖(PDF 등·업로드 완료 파일)은 확장자 배지를 보여준다.
function FileThumb({ name, file }: { name: string; file?: File }) {
  const isImage = Boolean(file?.type.startsWith('image/'));
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  // blob URL은 StrictMode 이중 실행에서 먼저 revoke될 수 있어 data URL로 읽는다(파일당 10MB·최대 5개).
  useEffect(() => {
    if (!file || !isImage) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPreview({ file, url: reader.result });
    };
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file, isImage]);
  const previewUrl = preview && preview.file === file ? preview.url : null;
  if (isImage && previewUrl) {
    return <ThumbImage src={previewUrl} alt="" />;
  }
  return <ThumbBadge>{fileExtension(name)}</ThumbBadge>;
}

// 첨부 파일 목록(썸네일·파일명·용량·삭제). 업로드 전 File과 업로드된 파일 정보 모두 받는다.
export function AttachedFileList({
  items,
  disabled,
  onRemove,
  'aria-label': ariaLabel = '첨부한 파일',
}: {
  items: AttachedFileItem[];
  disabled?: boolean;
  onRemove: (key: string) => void;
  'aria-label'?: string;
}) {
  if (items.length === 0) return null;
  return (
    <List aria-label={ariaLabel}>
      {items.map(({ key, name, size, file }) => (
        <Item key={key}>
          <FileThumb name={name} file={file} />
          <Info>
            <Name title={name}>{name}</Name>
            {size !== undefined && <Size>{formatFileSize(size)}</Size>}
          </Info>
          <RemoveButton
            type="button"
            disabled={disabled}
            aria-label={`${name} 삭제`}
            onClick={() => onRemove(key)}
          >
            <Icon src="/assets/icons/delete.svg" size={16} />
          </RemoveButton>
        </Item>
      ))}
    </List>
  );
}

const List = styled.ul({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  margin: 0,
  padding: 0,
  listStyle: 'none',
});

const Item = styled.li({
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  padding: 10,
  border: `1px solid ${c.gray100}`,
  borderRadius: 8,
  background: c.white,
});

const thumb = {
  width: 40,
  height: 40,
  flexShrink: 0,
  borderRadius: 6,
} as const;

const ThumbImage = styled.img({ ...thumb, objectFit: 'cover', background: c.gray50 });

const ThumbBadge = styled.span({
  ...thumb,
  display: 'grid',
  placeItems: 'center',
  background: c.gray50,
  color: c.gray500,
  ...textStyle.overline,
});

const Info = styled.div({
  flex: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
});

const Name = styled.span({
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  ...textStyle.caption,
  color: c.gray900,
});

const Size = styled.span({ ...textStyle.mInfoText, color: c.gray500 });

const RemoveButton = styled.button({
  display: 'grid',
  placeItems: 'center',
  width: 28,
  height: 28,
  flexShrink: 0,
  padding: 0,
  border: 0,
  borderRadius: 6,
  background: 'transparent',
  cursor: 'pointer',
  '&:hover:not(:disabled)': { background: c.gray50 },
  '&:disabled': { cursor: 'not-allowed', opacity: 0.4 },
});
