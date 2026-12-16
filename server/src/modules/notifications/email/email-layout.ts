export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// docs/design-tokens.md 값. 이메일 클라이언트는 CSS 변수를 지원하지 않아 hex로 옮겨 둔다.
const COLOR = {
  brand: '#006fff',
  pageBg: '#ffffff',
  boxBg: '#f4f4f4',
  title: '#101010',
  muted: '#858a99',
  onBrand: '#ffffff',
} as const;
const FONT = "-apple-system,'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif";

// 로고는 프론트 public 자산(/assets)을 프론트 origin으로 참조한다. 비즈니스 계정 알림은 SEMO.BIZ.
export type EmailBrand = 'semo' | 'biz';
const LOGO: Record<EmailBrand, { path: string; alt: string; width: number }> = {
  semo: { path: '/assets/SEMO.png', alt: 'SEMO', width: 110 },
  biz: { path: '/assets/SEMOBIZ.png', alt: 'SEMO.BIZ', width: 150 },
};

export interface EmailLayoutInput {
  /** 메일 제목(수신함에 보이는 값). */
  subject: string;
  /** HTML <title>. */
  title: string;
  /** 회색 카드 안의 본문. 한 항목이 한 문단이다. */
  lines: string[];
  /** 카드와 버튼 사이의 안내 문구. */
  notice: string;
  /** textLabel은 텍스트 본문에서 링크 앞에 붙는 이름이다. */
  button: { label: string; textLabel: string; url: string };
  footer: string;
  /** 로고 이미지를 가져올 프론트 origin(끝 슬래시 없음). */
  origin: string;
  brand: EmailBrand;
}

/**
 * 메일 공통 디자인. 문구는 전부 호출하는 쪽이 넘기고 여기서는 배치와 HTML escape만 맡는다.
 * 메일 클라이언트 호환을 위해 <table> + 인라인 스타일만 사용한다(flex/grid/<style> 금지).
 */
export function renderEmailLayout(input: EmailLayoutInput): RenderedEmail {
  const { subject, title, lines, notice, button, footer, origin, brand } = input;
  const text = [...lines, '', notice, `${button.textLabel}: ${button.url}`, '', footer].join('\n');
  const href = escapeHtml(button.url);
  const logo = LOGO[brand];
  const html = [
    `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>`,
    `<body style="margin:0;padding:0;background:${COLOR.pageBg};font-family:${FONT}">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR.pageBg};padding:32px 12px"><tr><td align="center">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">`,
    `<tr><td align="center" style="padding:0 0 20px"><img src="${escapeHtml(origin + logo.path)}" alt="${logo.alt}" width="${logo.width}" style="display:block;border:0;height:auto;width:${logo.width}px"></td></tr>`,
    `<tr><td style="background:${COLOR.boxBg};border-radius:16px;padding:28px 28px">`,
    ...lines.map(
      (line, i) =>
        `<p style="margin:${i === 0 ? 0 : 6}px 0 0;font-size:18px;line-height:1.6;color:${COLOR.title}">${escapeHtml(line)}</p>`,
    ),
    `</td></tr>`,
    `<tr><td align="center" style="padding:20px 0 24px;font-size:13px;line-height:1.6;color:${COLOR.muted}">${escapeHtml(notice)}</td></tr>`,
    `<tr><td align="center"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" style="background:${COLOR.brand};border-radius:12px">`,
    `<a href="${href}" style="display:inline-block;padding:16px 40px;font-size:16px;font-weight:700;color:${COLOR.onBrand};text-decoration:none">${escapeHtml(button.label)}</a>`,
    `</td></tr></table></td></tr>`,
    `<tr><td align="center" style="padding:32px 8px 0;font-size:12px;line-height:1.6;color:${COLOR.muted}">${escapeHtml(footer)}</td></tr>`,
    `</table></td></tr></table></body></html>`,
  ].join('');
  return { subject, text, html };
}
