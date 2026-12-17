// 카카오 JS SDK 중 이 앱이 쓰는 부분만 정의한다.
// https://developers.kakao.com/docs/latest/ko/kakaotalk-share/js-link
export interface KakaoShareLink {
  webUrl: string;
  mobileWebUrl: string;
}

export interface KakaoFeedMessage {
  objectType: 'feed';
  content: { title: string; imageUrl: string; link: KakaoShareLink };
  buttons: { title: string; link: KakaoShareLink }[];
}

export interface KakaoSdk {
  init(jsKey: string): void;
  isInitialized(): boolean;
  Share: { sendDefault(message: KakaoFeedMessage): void };
}

declare global {
  interface Window {
    Kakao?: KakaoSdk;
  }
}

export {};
