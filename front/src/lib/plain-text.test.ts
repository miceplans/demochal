import { describe, expect, it } from 'vitest';
import { htmlToPlainText, htmlToSingleLine } from './plain-text';

describe('htmlToPlainText', () => {
  it('블록 경계를 줄바꿈으로 남기고 태그를 걷어낸다', () => {
    expect(
      htmlToPlainText(
        '<div><h2>프로젝트 소개</h2><p>첫 줄<br>둘째 줄</p><p></p><p> </p><ul><li>항목</li></ul></div>',
      ),
    ).toBe('프로젝트 소개\n첫 줄\n둘째 줄\n\n항목');
  });

  it('HTML 엔티티를 풀어 쓴다', () => {
    expect(htmlToPlainText('A&amp;B &lt;tag&gt; &quot;q&quot; &#39;s&#39; &#x2764; a&nbsp;b')).toBe(
      'A&B <tag> "q" \'s\' ❤ a b',
    );
  });

  it('평문은 그대로 둔다', () => {
    expect(htmlToPlainText('그냥 평문 공고')).toBe('그냥 평문 공고');
  });
});

describe('htmlToSingleLine', () => {
  it('메타 description용으로 한 줄로 접는다', () => {
    expect(htmlToSingleLine('<p>첫 줄</p><p>둘째   줄</p>')).toBe('첫 줄 둘째 줄');
  });
});
