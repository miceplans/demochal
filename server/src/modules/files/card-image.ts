import sharp from 'sharp';

// 카드(약 320px)와 hero 광고(822×193)를 2배 밀도로 그릴 수 있는 최소 박스. 비율을 유지한 채 이 박스를
// 덮는 크기로 줄이므로 세로 포스터는 폭 640, 가로배너는 높이 386이 된다.
const CARD_BOX = { width: 640, height: 386 } as const;
const MAX_INPUT_PIXELS = 100_000_000;
export const CARD_IMAGE_CACHE_CONTROL = 'public, max-age=31536000, immutable';

// 파일마다 한 번만 만들고 내용이 바뀌지 않으므로 장기 캐시해도 안전하다.
export function cardImageKey(fileId: string): string {
  return `uploads/${fileId}.card.webp`;
}

/** 카드용 축소본(WebP). 움직이는 이미지이거나 원본보다 작아지지 않으면 null — 원본을 그대로 쓴다. */
export async function createCardImage(source: Buffer): Promise<Buffer | null> {
  const image = sharp(source, { limitInputPixels: MAX_INPUT_PIXELS });
  const { pages } = await image.metadata();
  if ((pages ?? 1) > 1) return null;
  const output = await image
    .rotate()
    .resize({ ...CARD_BOX, fit: 'outside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
  return output.length < source.length ? output : null;
}
