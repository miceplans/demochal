import type { KakaoSdk } from '@/types/kakao';
import { SITE_OG_IMAGE } from '@/lib/seo';

// 버전을 올릴 때는 integrity도 함께 바꾼다 — https://developers.kakao.com/docs/latest/ko/javascript/download
const SDK_URL = 'https://t1.kakaocdn.net/kakao_js_sdk/2.8.1/kakao.min.js';
const SDK_INTEGRITY = 'sha384-OL+ylM/iuPLtW5U3XcvLSGhE8JzReKDank5InqlHGWPhb4140/yrBw0bg0y7+C9J';

/** 카카오 JavaScript 키(공개 값, 콘솔에 등록한 도메인에서만 동작). 없으면 카카오톡 공유를 숨긴다. */
export const kakaoJsKey = () => process.env.NEXT_PUBLIC_KAKAO_JS_KEY?.trim() ?? '';

// SDK 스크립트는 페이지에 하나만 주입하고 재사용한다.
let cached: Promise<KakaoSdk> | null = null;

export function loadKakao(jsKey: string): Promise<KakaoSdk> {
  cached ??= new Promise<KakaoSdk>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = (message: string) => {
      // 다시 시도할 수 있게 캐시와 실패한 태그를 비운다.
      cached = null;
      script.remove();
      reject(new Error(message));
    };
    script.src = SDK_URL;
    script.integrity = SDK_INTEGRITY;
    script.crossOrigin = 'anonymous';
    script.async = true;
    script.onload = () => {
      const kakao = window.Kakao;
      if (!kakao) return fail('kakao sdk did not initialise');
      try {
        if (!kakao.isInitialized()) kakao.init(jsKey);
        resolve(kakao);
      } catch {
        fail('kakao sdk init failed');
      }
    };
    script.onerror = () => fail('kakao sdk failed to load');
    document.head.appendChild(script);
  });
  return cached;
}

/** 제목·이미지·링크 카드로 카카오톡 공유창을 연다. 이미지가 없으면 사이트 기본 공유 이미지를 쓴다. */
export function sendKakaoShare(
  kakao: KakaoSdk,
  { title, url, imageUrl }: { title: string; url: string; imageUrl?: string | null },
) {
  const link = { webUrl: url, mobileWebUrl: url };
  kakao.Share.sendDefault({
    objectType: 'feed',
    content: { title, imageUrl: new URL(imageUrl || SITE_OG_IMAGE.url, url).href, link },
    buttons: [{ title: '자세히 보기', link }],
  });
}
