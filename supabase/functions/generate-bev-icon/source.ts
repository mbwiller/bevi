// The app uploads an orientation-normalized JPEG at up to 1600px. Workers AI
// requires EVERY input image (not just the style refs) to be below 512px.
// Keep the original in Storage; prepare only the copy sent to the provider.
import { decodeJpeg } from './jpeg.ts';
import { decodePng, encodePng, type Raster } from './png.ts';
import { downscale } from './image.ts';

export const SOURCE_EDGE = 480;
const MAX_DECODE_EDGE = 4096;
const MAX_DECODE_PIXELS = 4 * 1024 * 1024;

export async function prepareSourcePhoto(bytes: Uint8Array): Promise<Uint8Array> {
  let source: Raster;
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    source = decodeJpeg(bytes, MAX_DECODE_EDGE, MAX_DECODE_PIXELS);
  } else if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    source = await decodePng(bytes, MAX_DECODE_EDGE, MAX_DECODE_PIXELS);
  } else {
    // Native and web creation re-encode HEIC/WebP to JPEG before upload.
    // Unsupported legacy/direct API uploads keep their photo; never repeatedly
    // spend provider calls on bytes that cannot be normalized here.
    throw new Error('source_format_unsupported');
  }
  const scale = Math.min(1, SOURCE_EDGE / Math.max(source.width, source.height));
  const sized = scale < 1
    ? downscale(source, Math.max(1, Math.round(source.width * scale)), Math.max(1, Math.round(source.height * scale)))
    : source;
  // Do not let the provider choose a black backdrop for transparent uploads.
  for (let i = 0; i < sized.data.length; i += 4) {
    const alpha = sized.data[i + 3] / 255;
    for (let c = 0; c < 3; c++) sized.data[i + c] = Math.round(sized.data[i + c] * alpha + 255 * (1 - alpha));
    sized.data[i + 3] = 255;
  }
  return await encodePng(sized);
}
