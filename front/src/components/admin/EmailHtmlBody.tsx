'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import styled from '@emotion/styled';
import DOMPurify from 'dompurify';

/** 외부에서 온 메일이므로 스크립트·폼을 걷어내고, 링크는 새 탭으로 연다. */
function buildDocument(html: string) {
  // 공고 본문용 전역 훅(lib/rich-text.ts)이 메일의 style을 지우지 않도록 별도 인스턴스를 쓴다.
  const clean = DOMPurify(window).sanitize(html, {
    WHOLE_DOCUMENT: true,
    FORBID_TAGS: ['form', 'input', 'button', 'textarea', 'select'],
  });
  return `<!DOCTYPE html><base target="_blank"><style>body{margin:0;overflow-wrap:anywhere}</style>${clean}`;
}

/**
 * 메일 HTML 본문. 메일의 스타일이 관리자 화면에 번지지 않도록 iframe에 격리한다.
 * sandbox에 allow-scripts가 없어 스크립트는 실행되지 않으며, allow-same-origin은 높이 측정에만 쓴다.
 */
export function EmailHtmlBody({ html }: { html: string }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const observerRef = useRef<ResizeObserver>(undefined);
  const [height, setHeight] = useState(0);
  const srcDoc = useMemo(() => buildDocument(html), [html]);
  useEffect(() => () => observerRef.current?.disconnect(), []);
  return (
    <Frame
      ref={frameRef}
      title="메일 본문"
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      srcDoc={srcDoc}
      style={{ height }}
      onLoad={() => {
        const body = frameRef.current?.contentDocument?.body;
        if (!body) return;
        const measure = () => setHeight(body.scrollHeight);
        measure();
        observerRef.current?.disconnect();
        observerRef.current = new ResizeObserver(measure);
        observerRef.current.observe(body);
      }}
    />
  );
}

const Frame = styled.iframe({ display: 'block', width: '100%', border: 0 });
