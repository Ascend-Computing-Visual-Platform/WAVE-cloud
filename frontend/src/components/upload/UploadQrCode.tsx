import { useEffect, useRef, useState } from "react";

interface UploadQrCodeProps {
  url: string;
  size?: number;
}

/**
 * 生成移动端上传的二维码。
 * 使用 qrcode 库将项目上传链接转为 SVG 数据 URL。
 */
export function UploadQrCode({ url, size = 90 }: UploadQrCodeProps) {
  const [svgDataUrl, setSvgDataUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const mountedRef = useRef(true);

  // 空值处理：不进入 effect，直接由渲染逻辑处理
  const isEmpty = !url;

  useEffect(() => {
    mountedRef.current = true;

    // 空值时由渲染逻辑处理，effect 里不 setState
    if (isEmpty) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const QRCode = (await import("qrcode")).default;
        const svgString = await QRCode.toString(url, {
          type: "svg",
          margin: 1,
          width: size,
          color: { dark: "#000000", light: "#ffffff" },
        });
        if (cancelled || !mountedRef.current) return;
        const blob = new Blob([svgString], { type: "image/svg+xml" });
        setSvgDataUrl(URL.createObjectURL(blob));
      } catch {
        if (!cancelled && mountedRef.current) setError(true);
      }
    })();

    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, [url, size, isEmpty]);

  if (error) {
    return (
      <div
        className="flex items-center justify-center rounded-[var(--radius-sm)] border border-dashed border-[var(--outline-variant)] bg-card"
        style={{ width: size, height: size }}
      >
        <i className="far fa-qrcode text-3xl text-muted-foreground" aria-hidden />
      </div>
    );
  }

  // 空值时直接返回占位，不依赖 effect 里的 setState
  if (isEmpty) {
    return (
      <div
        className="flex items-center justify-center rounded-[var(--radius-sm)] border border-dashed border-[var(--outline-variant)] bg-card"
        style={{ width: size, height: size }}
      >
        <i className="far fa-spinner-third fa-spin text-2xl text-muted-foreground" aria-hidden />
      </div>
    );
  }

  if (!svgDataUrl) {
    return (
      <div
        className="flex items-center justify-center rounded-[var(--radius-sm)] border border-dashed border-[var(--outline-variant)] bg-card"
        style={{ width: size, height: size }}
      >
        <i className="far fa-spinner-third fa-spin text-2xl text-muted-foreground" aria-hidden />
      </div>
    );
  }

  return (
    <img
      src={svgDataUrl}
      alt="扫描二维码上传图片"
      className="rounded-[var(--radius-sm)] border border-dashed border-[var(--outline-variant)] bg-white p-1"
      style={{ width: size, height: size }}
    />
  );
}
