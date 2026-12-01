// 서식 HTML(공고 상세 등)을 DOM 없이 평문으로 바꾼다 — 메타 description과 서버 렌더 본문(크롤러용)에 쓴다.
// 결과는 React 텍스트 노드로만 출력하므로(이스케이프됨) 정화가 아닌 표시용 변환이다.

const BLOCK_END = /<\/(p|div|li|h[1-6]|blockquote|tr)\s*>|<(br|hr)\b[^>]*>/gi;
const TAG = /<[^>]*>/g;
const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decodeEntities(text: string) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const code =
        entity[1] === 'x' || entity[1] === 'X'
          ? Number.parseInt(entity.slice(2), 16)
          : Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

/** 블록 경계는 줄바꿈으로 남기고 태그를 걷어낸 평문. 빈 줄은 하나로 줄인다. */
export function htmlToPlainText(html: string): string {
  return decodeEntities(html.replace(BLOCK_END, '\n').replace(TAG, ''))
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line, index, lines) => line || (index > 0 && lines[index - 1]))
    .join('\n')
    .trim();
}

/** 한 줄 요약용(메타 description 등) — 줄바꿈까지 공백으로 접는다. */
export function htmlToSingleLine(html: string): string {
  return htmlToPlainText(html).replace(/\s+/g, ' ').trim();
}
