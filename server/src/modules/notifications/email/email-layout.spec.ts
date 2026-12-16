import { describe, expect, it } from 'vitest';
import { renderEmailLayout } from './email-layout.js';

describe('renderEmailLayout', () => {
  const email = renderEmailLayout({
    subject: '제목',
    title: '<제목>',
    lines: ['첫 줄', '<b>둘째 줄</b>'],
    notice: '안내 & 문구',
    button: { label: '<버튼>', textLabel: '링크', url: 'https://semochall.example/a?b=1&c=2' },
    footer: '<하단>',
    origin: 'https://semochall.example',
    brand: 'semo',
  });

  it('넘겨받은 문구만 사용하고 알림 전용 문구를 넣지 않는다', () => {
    expect(email.subject).toBe('제목');
    expect(email.text).toBe(
      '첫 줄\n<b>둘째 줄</b>\n\n안내 & 문구\n링크: https://semochall.example/a?b=1&c=2\n\n<하단>',
    );
    expect(email.html).not.toContain('알림');
    expect(email.html).not.toContain('발신 전용');
  });

  it('HTML에 들어가는 문구와 링크를 모두 escape한다', () => {
    expect(email.html).toContain('<title>&lt;제목&gt;</title>');
    expect(email.html).toContain('&lt;b&gt;둘째 줄&lt;/b&gt;');
    expect(email.html).toContain('안내 &amp; 문구');
    expect(email.html).toContain('href="https://semochall.example/a?b=1&amp;c=2"');
    expect(email.html).toContain('>&lt;버튼&gt;</a>');
    expect(email.html).toContain('&lt;하단&gt;');
  });
});
