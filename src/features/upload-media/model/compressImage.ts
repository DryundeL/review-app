import { tr } from "../../../shared/i18n/index.ts";
import { validateImageFile } from "./validateImageFile.ts";

const MAX_SIDE = 1024;
const MIN_SIDE = 320;
const SIDE_STEP = 1.5;
const QUALITIES = [0.85, 0.75, 0.65, 0.5] as const;

export type CompressAttempt = { width: number; height: number; quality: number };

/**
 * Попытки сжатия от лучшей к худшей: сначала падает качество, затем размер.
 * Картинку никогда не увеличиваем, большую сторону не опускаем ниже 320 px.
 */
export function compressAttempts(width: number, height: number): CompressAttempt[] {
  const longest = Math.max(width, height);
  const attempts: CompressAttempt[] = [];
  let side = Math.min(longest, MAX_SIDE);
  for (;;) {
    const scale = side / longest;
    for (const quality of QUALITIES)
      attempts.push({
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
        quality,
      });
    if (side <= MIN_SIDE) return attempts;
    side = Math.max(MIN_SIDE, side / SIDE_STEP);
  }
}

function draw(
  image: ImageBitmap,
  { width, height }: CompressAttempt,
  background?: string,
): HTMLCanvasElement | null {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
  }
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, width, height);
  return canvas;
}

function encode(
  canvas: HTMLCanvasElement | null,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    if (canvas) canvas.toBlob(resolve, type, quality);
    else resolve(null);
  });
}

async function compress(image: ImageBitmap, maxBytes: number): Promise<File | null> {
  // Браузер без кодировщика WebP молча отдаёт PNG — тогда весь перебор идёт в JPEG.
  let webp = true;
  for (const attempt of compressAttempts(image.width, image.height)) {
    let blob = webp
      ? await encode(draw(image, attempt), "image/webp", attempt.quality)
      : null;
    if (blob?.type !== "image/webp") {
      webp = false;
      // В JPEG нет прозрачности: без белого фона она стала бы чёрной.
      blob = await encode(draw(image, attempt, "#fff"), "image/jpeg", attempt.quality);
    }
    if (blob && blob.size > 0 && blob.size <= maxBytes)
      return new File([blob], webp ? "image.webp" : "image.jpg", { type: blob.type });
  }
  return null;
}

/**
 * Ужимает фото до maxBytes. Подходящий файл возвращает без изменений, кроме JPEG:
 * сервер стирает EXIF, и снимок с телефона, повёрнутый только им, лёг бы на бок.
 * redraw перерисовывает любой файл.
 */
export async function compressImage(
  file: File,
  maxBytes: number,
  redraw = false,
): Promise<File> {
  if (!redraw && file.type !== "image/jpeg" && validateImageFile(file, maxBytes) === null)
    return file;
  let image: ImageBitmap | null = null;
  try {
    image = await createImageBitmap(file, { imageOrientation: "from-image" });
    const compressed = await compress(image, maxBytes);
    if (compressed) return compressed;
  } catch {
    // Не картинка или формат, который браузер не открывает: ошибка общая, ниже.
  } finally {
    image?.close();
  }
  throw new Error(
    tr(
      "Не удалось сжать фото, выберите другое",
      "Could not compress the photo, choose another one",
    ),
  );
}
