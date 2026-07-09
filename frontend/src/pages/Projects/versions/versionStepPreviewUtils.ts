export function clampParamNumber(value: number, min?: number, max?: number): number {
  let next = value;
  if (min !== undefined) next = Math.max(min, next);
  if (max !== undefined) next = Math.min(max, next);
  return next;
}

export function parseCommittedParamNumber(
  raw: string,
  fallback: number,
  min?: number,
  max?: number,
): number {
  const trimmed = raw.trim();
  if (trimmed === "") return fallback;
  const parsed = parseFloat(trimmed);
  if (Number.isNaN(parsed)) return fallback;
  return clampParamNumber(parsed, min, max);
}

export function drawImageToCanvas(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
) {
  ctx.fillStyle = "#1a1a1a";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
}

export function drawPlaceholderImage(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
) {
  ctx.fillStyle = "#e8e0d8";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#8ba4b8";
  ctx.fillRect(w * 0.05, h * 0.1, w * 0.35, h * 0.5);
  ctx.fillStyle = "#6b8f71";
  ctx.fillRect(w * 0.45, h * 0.25, w * 0.45, h * 0.4);
  ctx.fillStyle = "#c4a882";
  ctx.fillRect(w * 0.1, h * 0.65, w * 0.75, h * 0.25);
}

export function getImageDataFromSource(
  img: HTMLImageElement | null,
  w: number,
  h: number,
): ImageData | null {
  const temp = document.createElement("canvas");
  temp.width = w;
  temp.height = h;
  const ctx = temp.getContext("2d");
  if (!ctx) return null;
  if (img) {
    ctx.drawImage(img, 0, 0, w, h);
  } else {
    drawPlaceholderImage(ctx, w, h);
  }
  return ctx.getImageData(0, 0, w, h);
}
