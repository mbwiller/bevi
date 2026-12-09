import { prepareSourcePhoto, SOURCE_EDGE } from './source.ts';
import { decodePng, encodePng } from './png.ts';
import synthetic from './evaluation/synthetic-render.json' with { type: 'json' };

function assert(value: unknown, message = 'assertion failed'): asserts value {
  if (!value) throw new Error(message);
}
async function rejects(bytes: Uint8Array, message: string): Promise<void> {
  try { await prepareSourcePhoto(bytes); } catch { return; }
  throw new Error(message);
}

Deno.test('source: baseline JPEG becomes a bounded PNG while the original stays unchanged', async () => {
  const jpeg = Uint8Array.from(atob(synthetic.base64), (c) => c.charCodeAt(0));
  const original = jpeg.slice();
  const source = await decodePng(await prepareSourcePhoto(jpeg));
  assert(Math.max(source.width, source.height) === SOURCE_EDGE);
  assert(jpeg.every((byte, i) => byte === original[i]), 'never replace or mutate the original photo');
});

Deno.test('source: small transparent PNGs are composited on white without upscaling', async () => {
  const png = await encodePng({ width: 2, height: 1, data: new Uint8Array([0, 0, 0, 0, 20, 60, 100, 128]) });
  const source = await decodePng(await prepareSourcePhoto(png));
  assert(source.width === 2 && source.height === 1);
  assert(source.data.slice(0, 4).every((value) => value === 255));
  assert(source.data[4] === 137 && source.data[5] === 157 && source.data[6] === 177 && source.data[7] === 255);
});

Deno.test('source: hostile dimensions, truncated frames and unsupported formats fail before decoding', async () => {
  // SOI + baseline SOF declaring an impossible source, without allocating it.
  const hugeJpeg = new Uint8Array([255, 216, 255, 192, 0, 17, 8, 255, 255, 255, 255, 3, 1, 17, 0, 2, 17, 1, 3, 17, 1]);
  await rejects(hugeJpeg, 'oversized JPEG should fail');
  await rejects(new Uint8Array([255, 216, 255, 192, 0, 17]), 'truncated JPEG should fail');
  await rejects(new TextEncoder().encode('RIFFlegacy-webp'), 'legacy WebP should fail explicitly');
  const png = await encodePng({ width: 1, height: 1, data: new Uint8Array(4) });
  const hugePng = png.slice();
  new DataView(hugePng.buffer).setUint32(16, 4097);
  await rejects(hugePng, 'oversized PNG should fail');
  await rejects(png.slice(0, png.length - 1), 'truncated PNG should fail');
});

Deno.test('source: decompression is bounded by the declared PNG dimensions', async () => {
  const png = await encodePng({ width: 2, height: 1, data: new Uint8Array(8) });
  new DataView(png.buffer).setUint32(16, 1);
  await rejects(png, 'extra decompressed scanline bytes should fail');
});

Deno.test('source: a frame header alone, replacement frame or incomplete entropy is not a photograph', async () => {
  const frame = (width: number, height: number) => [255, 192, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 17, 0, 2, 17, 1, 3, 17, 1];
  await rejects(new Uint8Array([255, 216, ...frame(1, 1), 255, 217]), 'header-only JPEG should fail');
  await rejects(new Uint8Array([255, 216, ...frame(1, 1), ...frame(2049, 2049), 255, 217]), 'duplicate frame should fail');
  await rejects(new Uint8Array([255, 216, ...frame(2049, 2049), 255, 217]), 'pixel cap must be checked inside the decoder');
  const valid = Uint8Array.from(atob(synthetic.base64), (c) => c.charCodeAt(0));
  await rejects(valid.slice(0, valid.length - 2), 'missing EOI should fail');
  await rejects(new Uint8Array([...valid.slice(0, Math.floor(valid.length / 2)), 255, 217]), 'truncated entropy should fail');
});
