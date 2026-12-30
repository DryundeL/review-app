export type PhotoSize = { width: number; height: number };
/** `x` and `y` are the centre of the frame as a share of the photo, 0 to 1. */
export type CropView = { zoom: number; x: number; y: number };

export const MAX_ZOOM = 4;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

/** The square of the photo under the frame; it never leaves the photo. */
export function cropSquare({ width, height }: PhotoSize, { zoom, x, y }: CropView) {
  const side = Math.max(
    1,
    Math.round(Math.min(width, height) / clamp(zoom, 1, MAX_ZOOM)),
  );
  return {
    sx: Math.round(clamp(x * width - side / 2, 0, width - side)),
    sy: Math.round(clamp(y * height - side / 2, 0, height - side)),
    side,
  };
}

/** Moves the frame by shares of its own side. */
export function moveCrop(
  size: PhotoSize,
  view: CropView,
  dx: number,
  dy: number,
): CropView {
  const { sx, sy, side } = cropSquare(size, view);
  const centre = (start: number, move: number, length: number) =>
    clamp(start + side / 2 + move * side, side / 2, length - side / 2) / length;
  return {
    zoom: view.zoom,
    x: centre(sx, dx, size.width),
    y: centre(sy, dy, size.height),
  };
}
