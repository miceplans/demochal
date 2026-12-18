import type { GoogleGeocoderResult, GoogleLatLng, GoogleMapsApi } from '@/types/google-maps';

// JS API 스크립트는 페이지에 하나만 주입한다 — 지도 컴포넌트가 여러 번 마운트돼도 재사용한다.
let cached: Promise<GoogleMapsApi> | null = null;

export function loadGoogleMaps(apiKey: string): Promise<GoogleMapsApi> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('google maps cannot load during ssr'));
  }
  cached ??= new Promise<GoogleMapsApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`;
    script.async = true;
    script.onload = () => {
      if (window.google?.maps) resolve(window.google.maps);
      else reject(new Error('google maps api did not initialise'));
    };
    script.onerror = () => {
      // 재시도 가능하게 캐시를 비운다(키 오기입·네트워크 오류 등).
      cached = null;
      reject(new Error('google maps script failed to load'));
    };
    document.head.appendChild(script);
  });
  return cached;
}

const authFailureListeners = new Set<() => void>();
let authFailed = false;

/**
 * 키 제한·결제 미설정 등 인증 실패는 스크립트 로드도, 타일 로드도 성공한 채로 구글이 오류창을
 * 띄운다. 구글은 이때 전역 `gm_authFailure`를 호출하므로 이를 받아 지도 컴포넌트가 폰백하게 한다.
 * https://developers.google.com/maps/documentation/javascript/events#auth-errors
 */
export function onGoogleMapsAuthFailure(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  if (authFailed) {
    listener();
    return () => {};
  }
  (window as Window & { gm_authFailure?: () => void }).gm_authFailure = () => {
    authFailed = true;
    for (const notify of authFailureListeners) notify();
  };
  authFailureListeners.add(listener);
  return () => authFailureListeners.delete(listener);
}

// Geocoder 콜백을 프로미스로 감싼다. 실패(Zero Results 등)는 null을 돌려 호출부가 폰백하게 한다.
export function geocodeAddress(maps: GoogleMapsApi, address: string): Promise<GoogleLatLng | null> {
  return new Promise((resolve) => {
    try {
      new maps.Geocoder().geocode({ address }, (results: GoogleGeocoderResult[] | null, status) => {
        if (status === 'OK' && results?.length) resolve(results[0].geometry.location);
        else resolve(null);
      });
    } catch {
      resolve(null);
    }
  });
}

/**
 * 주소 검색 → 좌표. 지오코딩 결과가 없으면 null을 돌리고, JS API 스크립트 로드 실패는
 * reject로 그대로 전파한다 — 호출부가 둘을 구분해 안내한다.
 * 첫 결과만 쓴다(자동완성 드롭다운은 Places API라 별도 계약 — Issue 범위 제외).
 * 키 미설정은 이 함수가 아니라 호출부가 가드한다.
 */
export async function searchAddress(
  apiKey: string,
  query: string,
): Promise<{ latitude: number; longitude: number } | null> {
  const maps = await loadGoogleMaps(apiKey);
  const location = await geocodeAddress(maps, query);
  return location ? { latitude: location.lat(), longitude: location.lng() } : null;
}
