import { describe, expect, it, vi } from 'vitest';
import { IS_PUBLIC_KEY } from '../auth/public.decorator.js';
import { ChallengesController } from './challenges.controller.js';

describe('ChallengesController 공개 조회', () => {
  it.each(['list', 'findOne', 'getStats', 'listSimilar'] as const)(
    '%s는 로그인 없이 조회할 수 있다(draft는 서비스에서 제외)',
    (handler) => {
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, ChallengesController.prototype[handler])).toBe(
        true,
      );
    },
  );

  it.each(['listRecommended', 'findMine', 'getMineStats', 'create'] as const)(
    '%s는 세션이 필요하다',
    (handler) => {
      expect(
        Reflect.getMetadata(IS_PUBLIC_KEY, ChallengesController.prototype[handler]),
      ).toBeUndefined();
    },
  );
});

describe('ChallengesController.findOne', () => {
  it.each([
    ['1024', 'findByPublicNo', 1024],
    ['34855cf3-2883-4b72-89cf-b103e8eefe93', 'findById', '34855cf3-2883-4b72-89cf-b103e8eefe93'],
    // integer 범위를 넘을 수 있는 값은 순번으로 보지 않는다.
    ['1234567890', 'findById', '1234567890'],
  ] as const)('%s는 %s로 조회한다', (id, method, arg) => {
    const service = { findById: vi.fn(), findByPublicNo: vi.fn() };
    new ChallengesController(service as never, {} as never).findOne(id);
    expect(service[method]).toHaveBeenCalledWith(arg);
  });
});
