import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { IS_WAVE_CLIENT } from "@/brand";
import { useTheme } from "@/hooks/useTheme";
import { AboutNavigation } from "@/pages/About/AboutNavigation";

const VIDEO_URL = "/media/wave-defense-demo-web-v1.mp4";
const ORIGINAL_VIDEO_URL = "/media/wave-defense-demo.mp4";

/** Public viewing page: no workspace, account or API requests are needed. */
export function DemoVideoPage() {
  const { resolved } = useTheme();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "WAVE · 答辩演示";
    return () => { document.title = previousTitle; };
  }, []);

  function retry() {
    setFailed(false);
    videoRef.current?.load();
  }

  return (
    <div className="min-h-full bg-background text-foreground">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-5 sm:px-8">
        <Link to="/home" aria-label="进入 WAVE 平台" className="rounded-lg focus-visible:outline-2 focus-visible:outline-primary">
          <img src={`/media/wave-logo-${resolved}-v1.webp`} alt="WAVE" className="h-12 w-auto" />
        </Link>
        <Link to="/home" className="inline-flex min-h-11 items-center rounded-full bg-muted px-5 text-sm font-medium hover:bg-accent">
          进入平台
        </Link>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 pb-10 sm:px-8">
        <AboutNavigation />
        <div className="space-y-3 pt-3">
          <p className="text-xs font-medium tracking-[0.2em] text-primary">WAVE VISUAL AI PLATFORM</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">WAVE 答辩演示</h1>
          <p className="text-sm leading-6 text-muted-foreground sm:text-base">观看完整演示，了解 WAVE 视觉 AI 平台。点击播放即可观看，支持全屏播放。</p>
        </div>

        <section aria-label="答辩演示视频" className="overflow-hidden rounded-2xl bg-muted">
          {/* No separate caption track was supplied with this recording. */}
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <video
            ref={videoRef}
            src={VIDEO_URL}
            poster="/media/wave-defense-poster-v1.webp"
            controls
            playsInline
            preload="metadata"
            aria-label="WAVE 答辩演示视频"
            className="aspect-video w-full bg-black object-contain"
            onError={() => setFailed(true)}
            onLoadedData={() => setFailed(false)}
          >
            你的浏览器暂不支持在线播放，请使用下方链接打开视频。
          </video>
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 text-sm sm:px-6">
            <span className="text-muted-foreground">建议横屏观看，获得更清晰的演示效果。</span>
            <div className="flex flex-wrap gap-4">
              <a href={VIDEO_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline">
                直接打开视频
              </a>
              <a href={ORIGINAL_VIDEO_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-muted-foreground underline-offset-4 hover:underline">
                查看原画视频
              </a>
            </div>
          </div>
        </section>

        {failed ? (
          <div role="alert" className="rounded-2xl bg-muted p-5 text-sm leading-6">
            <p>视频暂时无法播放，请检查网络后重试，或点击“直接打开视频”。</p>
            <button type="button" onClick={retry} className="mt-3 min-h-11 rounded-full bg-primary px-5 font-medium text-primary-foreground">
              重新加载
            </button>
          </div>
        ) : null}
      </main>

      {!IS_WAVE_CLIENT ? (
        <footer className="px-4 pb-6 text-center text-xs text-muted-foreground">
          <a href="https://beian.miit.gov.cn" target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">
            湘ICP备2026034689号
          </a>
        </footer>
      ) : null}
    </div>
  );
}
