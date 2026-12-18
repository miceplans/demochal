import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { createCardImage } from './card-image.js';

function png(width: number, height: number) {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: '#888',
      noise: { type: 'gaussian', mean: 128, sigma: 30 },
    },
  })
    .png()
    .toBuffer();
}

describe('createCardImage', () => {
  it('세로 포스터는 폭 640 WebP로 줄인다', async () => {
    const card = await createCardImage(await png(1280, 1810));
    expect(await sharp(card!).metadata()).toMatchObject({
      format: 'webp',
      width: 640,
      height: 905,
    });
  });

  it('가로배너는 2배 밀도 높이(386)를 유지한다', async () => {
    const card = await createCardImage(await png(3288, 772));
    expect(await sharp(card!).metadata()).toMatchObject({ width: 1644, height: 386 });
  });

  it('작은 이미지는 확대하지 않는다', async () => {
    const card = await createCardImage(await png(300, 200));
    expect(await sharp(card!).metadata()).toMatchObject({ width: 300, height: 200 });
  });

  it('움직이는 이미지는 첫 장면만 남지 않도록 변환하지 않는다', async () => {
    const frames = await Promise.all([png(100, 100), png(100, 100)]);
    const animated = await sharp(frames, { join: { animated: true } })
      .webp()
      .toBuffer();
    expect((await sharp(animated).metadata()).pages).toBe(2);
    await expect(createCardImage(animated)).resolves.toBeNull();
  });
});
