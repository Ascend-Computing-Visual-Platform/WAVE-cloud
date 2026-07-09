import i18n from "@/i18n";
import { getImageDataFromSource } from "./versionStepPreviewUtils";

function sourceCanvasFromImageData(imgData: ImageData): HTMLCanvasElement {
  const temp = document.createElement("canvas");
  temp.width = imgData.width;
  temp.height = imgData.height;
  temp.getContext("2d")!.putImageData(imgData, 0, 0);
  return temp;
}

export function drawProcessedAugmentation(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  type: string,
  params: Record<string, unknown>,
) {
  const imgData = getImageDataFromSource(img, w, h);
  if (!imgData) return;
  applyAugmentationEffect(ctx, w, h, type, params, imgData);
}

export function drawProcessedAugmentationFromPlaceholder(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  type: string,
  params: Record<string, unknown>,
) {
  const imgData = getImageDataFromSource(null, w, h);
  if (!imgData) return;
  applyAugmentationEffect(ctx, w, h, type, params, imgData);
}

function applyAugmentationEffect(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  type: string,
  params: Record<string, unknown>,
  imgData: ImageData,
) {
  const source = sourceCanvasFromImageData(imgData);

  switch (type) {
    case "flip":
    case "bb-flip": {
      ctx.fillStyle = "#1a1a1a";
      ctx.fillRect(0, 0, w, h);
      const dir = (params.direction as string) ?? "horizontal";
      ctx.save();
      if (dir === "horizontal" || dir === "both") ctx.scale(-1, 1);
      if (dir === "vertical" || dir === "both") ctx.scale(1, -1);
      ctx.drawImage(
        source,
        dir === "horizontal" || dir === "both" ? -w : 0,
        dir === "vertical" || dir === "both" ? -h : 0,
        w,
        h,
      );
      ctx.restore();
      break;
    }
    case "rotate-90":
    case "bb-rotate-90": {
      ctx.fillStyle = "#1a1a1a";
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(source, -w / 2, -h / 2, w, h);
      ctx.restore();
      break;
    }
    case "rotation":
    case "bb-rotation": {
      const deg = ((params.degrees as number) ?? 15) * 0.5;
      ctx.fillStyle = "#1a1a1a";
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate((deg * Math.PI) / 180);
      ctx.drawImage(source, -w / 2, -h / 2, w, h);
      ctx.restore();
      break;
    }
    case "grayscale":
    case "bb-grayscale": {
      const data = new Uint8ClampedArray(imgData.data);
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i]!;
        const g = data[i + 1]!;
        const b = data[i + 2]!;
        const avg = r * 0.299 + g * 0.587 + b * 0.114;
        data[i] = avg;
        data[i + 1] = avg;
        data[i + 2] = avg;
      }
      ctx.putImageData(new ImageData(data, w, h), 0, 0);
      break;
    }
    case "brightness":
    case "bb-brightness": {
      const range = ((params.range as number) ?? 0.2) * 255 * 0.5;
      const data = new Uint8ClampedArray(imgData.data);
      for (let i = 0; i < data.length; i += 4) {
        data[i] = Math.min(255, data[i]! + range);
        data[i + 1] = Math.min(255, data[i + 1]! + range);
        data[i + 2] = Math.min(255, data[i + 2]! + range);
      }
      ctx.putImageData(new ImageData(data, w, h), 0, 0);
      break;
    }
    case "exposure":
    case "bb-exposure": {
      const range = ((params.range as number) ?? 0.2) * 255 * 0.3;
      const data = new Uint8ClampedArray(imgData.data);
      for (let i = 0; i < data.length; i += 4) {
        data[i] = Math.min(255, data[i]! + range);
        data[i + 1] = Math.min(255, data[i + 1]! + range);
        data[i + 2] = Math.min(255, data[i + 2]! + range);
      }
      ctx.putImageData(new ImageData(data, w, h), 0, 0);
      break;
    }
    case "blur":
    case "bb-blur": {
      const kernel = ((params.max_kernel as number) ?? 5) * 0.6;
      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = w;
      tempCanvas.height = h;
      const tempCtx = tempCanvas.getContext("2d")!;
      tempCtx.filter = `blur(${kernel}px)`;
      tempCtx.drawImage(source, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(tempCanvas, 0, 0);
      break;
    }
    case "noise":
    case "bb-noise": {
      const std = ((params.std as number) ?? 25) * 0.5;
      const data = new Uint8ClampedArray(imgData.data);
      for (let i = 0; i < data.length; i += 4) {
        const noise = (Math.random() - 0.5) * std * 2;
        data[i] = Math.max(0, Math.min(255, data[i]! + noise));
        data[i + 1] = Math.max(0, Math.min(255, data[i + 1]! + noise));
        data[i + 2] = Math.max(0, Math.min(255, data[i + 2]! + noise));
      }
      ctx.putImageData(new ImageData(data, w, h), 0, 0);
      break;
    }
    case "hue": {
      const range = ((params.range as number) ?? 20) * 0.5;
      const data = new Uint8ClampedArray(imgData.data);
      for (let i = 0; i < data.length; i += 4) {
        const shift = range * 2.8;
        data[i] = Math.max(0, Math.min(255, data[i]! + shift));
        data[i + 1] = Math.max(0, Math.min(255, data[i + 1]! - shift * 0.3));
        data[i + 2] = Math.max(0, Math.min(255, data[i + 2]! - shift * 0.5));
      }
      ctx.putImageData(new ImageData(data, w, h), 0, 0);
      break;
    }
    case "saturation": {
      const range = ((params.range as number) ?? 0.3) * 0.5;
      const data = new Uint8ClampedArray(imgData.data);
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i]!;
        const g = data[i + 1]!;
        const b = data[i + 2]!;
        const avg = r * 0.299 + g * 0.587 + b * 0.114;
        const factor = 1 + range;
        data[i] = Math.max(0, Math.min(255, avg + (r - avg) * factor));
        data[i + 1] = Math.max(0, Math.min(255, avg + (g - avg) * factor));
        data[i + 2] = Math.max(0, Math.min(255, avg + (b - avg) * factor));
      }
      ctx.putImageData(new ImageData(data, w, h), 0, 0);
      break;
    }
    case "crop":
    case "bb-crop": {
      const minArea = (params.min_area as number) ?? 0.5;
      const scale = Math.sqrt(minArea);
      const cropW = w * scale;
      const cropH = h * scale;
      const ox = (w - cropW) / 2;
      const oy = (h - cropH) / 2;
      ctx.fillStyle = "#d0d0d0";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(source, ox, oy, cropW, cropH, ox, oy, cropW, cropH);
      ctx.strokeStyle = "rgba(255,107,53,0.6)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(ox, oy, cropW, cropH);
      break;
    }
    default:
      ctx.putImageData(imgData, 0, 0);
      break;
  }
}

export function drawProcessedPreprocessing(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  type: string,
  params: Record<string, unknown>,
) {
  const imgData = getImageDataFromSource(img, w, h);
  if (!imgData) return;
  applyPreprocessingEffect(ctx, w, h, type, params, imgData);
}

export function drawProcessedPreprocessingFromPlaceholder(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  type: string,
  params: Record<string, unknown>,
) {
  const imgData = getImageDataFromSource(null, w, h);
  if (!imgData) return;
  applyPreprocessingEffect(ctx, w, h, type, params, imgData);
}

function applyPreprocessingEffect(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  type: string,
  params: Record<string, unknown>,
  imgData: ImageData,
) {
  switch (type) {
    case "auto-orient": {
      ctx.fillStyle = "#1a1a1a";
      ctx.fillRect(0, 0, w, h);
      ctx.putImageData(imgData, 0, 0);
      break;
    }
    case "resize": {
      const targetW = (params.width as number) ?? 512;
      const targetH = (params.height as number) ?? 512;
      const strategy = (params.strategy as string) ?? "stretch";
      const previewW = Math.round(w * 0.85);
      const previewH = Math.round((targetH / targetW) * previewW);

      ctx.fillStyle = "#1a1a1a";
      ctx.fillRect(0, 0, w, h);

      const temp = document.createElement("canvas");
      temp.width = w;
      temp.height = h;
      const tempCtx = temp.getContext("2d")!;
      tempCtx.putImageData(imgData, 0, 0);

      const ox = (w - previewW) / 2;
      const oy = (h - previewH) / 2;

      if (strategy === "stretch") {
        ctx.drawImage(temp, ox, oy, previewW, previewH);
      } else if (strategy === "fit") {
        const fitScale = Math.min(previewW / w, previewH / h);
        const dw = w * fitScale;
        const dh = h * fitScale;
        ctx.drawImage(temp, ox + (previewW - dw) / 2, oy + (previewH - dh) / 2, dw, dh);
      } else {
        const fillScale = Math.max(previewW / w, previewH / h);
        const sw = previewW / fillScale;
        const sh = previewH / fillScale;
        ctx.drawImage(temp, (w - sw) / 2, (h - sh) / 2, sw, sh, ox, oy, previewW, previewH);
      }
      break;
    }
    case "grayscale": {
      const data = new Uint8ClampedArray(imgData.data);
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i]!;
        const g = data[i + 1]!;
        const b = data[i + 2]!;
        const avg = r * 0.299 + g * 0.587 + b * 0.114;
        data[i] = avg;
        data[i + 1] = avg;
        data[i + 2] = avg;
      }
      ctx.putImageData(new ImageData(data, w, h), 0, 0);
      break;
    }
    case "contrast": {
      const method = (params.method as string) ?? "clahe";
      const data = new Uint8ClampedArray(imgData.data);
      if (method === "histeq") {
        const hist = new Array<number>(256).fill(0);
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i]!;
          const g = data[i + 1]!;
          const b = data[i + 2]!;
          const lum = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
          hist[lum] = (hist[lum] ?? 0) + 1;
        }
        const cdf = new Array<number>(256).fill(0);
        cdf[0] = hist[0] ?? 0;
        for (let i = 1; i < 256; i++) {
          cdf[i] = cdf[i - 1]! + (hist[i] ?? 0);
        }
        const cdfMin = cdf.find((v): v is number => v > 0) ?? 0;
        const total = w * h;
        for (let i = 0; i < data.length; i += 4) {
          for (let c = 0; c < 3; c++) {
            const v = data[i + c]!;
            data[i + c] = Math.round(((cdf[v]! - cdfMin) / (total - cdfMin)) * 255);
          }
        }
      } else {
        const clipLimit = (params.clip_limit as number) ?? 2.0;
        const factor = 1 + clipLimit * 0.15;
        for (let i = 0; i < data.length; i += 4) {
          for (let c = 0; c < 3; c++) {
            const v = data[i + c]!;
            data[i + c] = Math.max(0, Math.min(255, Math.round((v - 128) * factor + 128)));
          }
        }
      }
      ctx.putImageData(new ImageData(data, w, h), 0, 0);
      break;
    }
    case "random-sample": {
      ctx.putImageData(imgData, 0, 0);
      const ratio = (params.ratio as number) ?? 0.5;
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 13px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        i18n.t("projects:versionsPage.dialog.randomSamplePreview", {
          percent: `${(ratio * 100).toFixed(0)}%`,
        }),
        w / 2,
        h / 2,
      );
      ctx.textAlign = "start";
      break;
    }
    default:
      ctx.putImageData(imgData, 0, 0);
      break;
  }
}
