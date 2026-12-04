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

function fileExtension(file: File) {
  const dot = file.name.lastIndexOf('.');
  return dot > 0 ? file.name.slice(dot + 1).toUpperCase() : 'FILE';
}

// 이미지 파일은 미리보기 썸네일, 그 밖(PDF 등)은 확장자 배지를 보여준다.
function FileThumb({ file }: { file: File }) {
  const isImage = file.type.startsWith('image/');
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  // blob URL은 StrictMode 이중 실행에서 먼저 revoke될 수 있어 data URL로 읽는다(파일당 10MB·최대 5개).
  useEffect(() => {
    if (!isImage) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPreview({ file, url: reader.result });
    };
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file, isImage]);
  const previewUrl = preview?.file === file ? preview.url : null;
  if (isImage && previewUrl) {
    return <ThumbImage src={previewUrl} alt="" />;
  }
  return <ThumbBadge>{fileExtension(file)}</ThumbBadge>;
}

// 업로드 전 선택한 파일 목록(썸네일·파일명·용량·삭제).
export function AttachedFileList({
  files,
  disabled,
  onRemove,
  'aria-label': ariaLabel = '첨부한 파일',
}: {
  files: File[];
  disabled?: boolean;
  onRemove: (index: number) => void;
  'aria-label'?: string;
}) {
  if (files.length === 0) return null;
  return (
    <List aria-label={ariaLabel}>
      {files.map((file, index) => (
        <Item key={`${file.name}-${file.size}-${file.lastModified}-${index}`}>
          <FileThumb file={file} />
          <Info>
            <Name title={file.name}>{file.name}</Name>
            <Size>{formatFileSize(file.size)}</Size>
          </Info>
          <RemoveButton
            type="button"
            disabled={disabled}
            aria-label={`${file.name} 삭제`}
            onClick={() => onRemove(index)}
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
