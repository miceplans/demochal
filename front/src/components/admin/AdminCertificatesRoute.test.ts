import { expect, it, vi } from 'vitest';
import AdminCertificatesRoute from '@/app/admin/(console)/certificates/page';

const { headers, redirect } = vi.hoisted(() => ({ headers: vi.fn(), redirect: vi.fn() }));
vi.mock('next/headers', () => ({ headers }));
vi.mock('next/navigation', () => ({ redirect }));

it.each([
  ['admin.semochall.com', '/portfolio-badges'],
  ['localhost:3000', '/admin/portfolio-badges'],
])('기존 상장 인증 주소에서 %s의 통합 페이지로 이동한다', async (host, path) => {
  headers.mockResolvedValue(new Headers({ host }));
  await AdminCertificatesRoute();
  expect(redirect).toHaveBeenLastCalledWith(path);
});
