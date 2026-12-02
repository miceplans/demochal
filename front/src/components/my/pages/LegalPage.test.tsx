import { ThemeProvider } from '@emotion/react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { theme } from '@/styles/theme';
import { LegalPageBody, type LegalKind } from './LegalPage';

afterEach(cleanup);

describe('LegalPageBody', () => {
  it.each<[LegalKind, string, string]>([
    ['privacy-consent', '개인정보 수집·이용 동의', '제4 조 (동의를 거부할 권리 및 불이익)'],
    ['business-info-consent', '기관회원 정보 수집·이용 동의', '제3 조 (사업자 정보 확인 및 공개)'],
    ['marketing-consent', '마케팅 정보 수신 동의', '제5 조 (동의 거부 및 철회)'],
    ['application-consent', '개인정보 제3자 제공 동의 (챌린지 지원)', '제3 조 (제공 항목)'],
  ])('renders the %s document with its articles', (kind, title, article) => {
    render(
      <ThemeProvider theme={theme}>
        <LegalPageBody kind={kind} />
      </ThemeProvider>,
    );

    expect(screen.getByRole('heading', { name: title })).not.toBeNull();
    expect(screen.getByText(article)).not.toBeNull();
    expect(screen.getByText('부칙')).not.toBeNull();
  });
});
