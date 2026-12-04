'use client';

import { useState, type ChangeEvent, type DragEvent } from 'react';
import styled from '@emotion/styled';
import { Icon } from '@/components/common/Primitives';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';

// accept 속성("image/*,application/pdf,.hwp")과 같은 규칙으로 드롭한 파일을 거른다.
function matchesAccept(file: File, accept?: string) {
  if (!accept) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return accept
    .split(',')
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean)
    .some((token) => {
      if (token.startsWith('.')) return name.endsWith(token);
      if (token.endsWith('/*')) return type.startsWith(token.slice(0, -1));
      return type === token;
    });
}

// 파일 업로드 공통 박스(피그마 1501:8573). 클릭 선택과 드래그 앤 드롭을 모두 받는다.
// 선택한 파일은 onFiles로 넘기고 input 값은 비워 같은 파일도 다시 고를 수 있다.
export function FileUploader({
  label = '파일을 업로드해 주세요',
  hint,
  accept,
  multiple,
  disabled,
  required,
  'aria-label': ariaLabel,
  onFiles,
}: {
  label?: string;
  /** 라벨 아래 보조 문구(허용 형식·용량 등). */
  hint?: string;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  required?: boolean;
  'aria-label'?: string;
  onFiles: (files: File[]) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length > 0) onFiles(files);
  };
  // 드롭을 받지 않으면 브라우저가 파일을 새 탭으로 열어 작성 중인 폼을 잃는다.
  const handleDragOver = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
    if (!disabled) setDragging(true);
  };
  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    const dropped = Array.from(event.dataTransfer.files).filter((file) =>
      matchesAccept(file, accept),
    );
    const files = multiple ? dropped : dropped.slice(0, 1);
    if (files.length > 0) onFiles(files);
  };
  return (
    <Box
      disabled={disabled}
      dragging={dragging}
      onDragOver={handleDragOver}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <FolderIcon src="/assets/icons/upload-folder.svg" width={26} height={19} />
      <Texts>
        <span>{label}</span>
        {hint && <Hint>{hint}</Hint>}
      </Texts>
      <HiddenInput
        type="file"
        aria-label={ariaLabel}
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        required={required}
        onChange={handleChange}
      />
    </Box>
  );
}

const Box = styled.label<{ disabled?: boolean; dragging?: boolean }>(({ disabled, dragging }) => ({
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  padding: '16px 14px',
  border: `1px dashed ${dragging ? c.primary : c.gray200}`,
  borderRadius: 8,
  background: dragging ? c.gray50 : undefined,
  color: c.gray900,
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.5 : 1,
  ...textStyle.body,
  '&:hover': disabled ? undefined : { borderColor: c.primary },
  '&:focus-within': { borderColor: c.primary },
}));

const FolderIcon = styled(Icon)({ flexShrink: 0 });

const Texts = styled.span({
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
  minWidth: 0,
  overflowWrap: 'anywhere',
});

const Hint = styled.span({ ...textStyle.caption, color: c.gray500 });

const HiddenInput = styled.input({
  position: 'absolute',
  width: 1,
  height: 1,
  opacity: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
});
