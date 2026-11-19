# 答辩演示视频

网站导航的「答辩演示」和「团队介绍」页面的同名子标签均指向 `/demo`。
这是供评委扫码观看的公开页面，无需登录或先同意平台隐私协议；业务页面仍走原有登录和隐私确认流程。

## 视频与构建

- 视频源文件：`frontend/public/media/wave-defense-demo.mp4`（约 73 MB）。
- 浏览器地址：`/media/wave-defense-demo.mp4`，与网站同域。
- 原始文件是用户提供的 `WAVE_答辩演示视频 (1).mp4`，复制到项目后无需依赖原始本机路径。
- `npm run build` 会将视频复制到 `frontend/dist/media/`。现有前端镜像和 `deploy/Dockerfile` 会包含这个文件，无需额外配置视频 API。
- 文件使用 H.264 视频与 AAC 音频，MP4 元数据位于媒体数据之前，可提前加载播放信息。页面仅预加载元数据，由用户点击播放，支持手机内联播放、全屏和拖动进度。

部署或通过 Git 同步源码时，必须带上这个 MP4 文件；仅同步 TSX 文件无法播放视频。若手动上传静态产物，应上传完整的 `frontend/dist/`。

## 部署后的二维码

二维码应编码 **网站的 HTTPS 地址加 `/demo`**。若沿用当前 Nginx 配置中的正式域名，则为：

```text
https://wave-acvp-cloud.site/demo
```

该地址是部署后的目标地址，不代表此改动已上线。生成二维码前，用手机无痕窗口打开正式地址，确认无需登录、视频能播放，并能拖动到后半段。

可检查视频请求是否支持分段下载（期望 `206 Partial Content`、`Content-Type: video/mp4` 及 `Content-Range`）：

```sh
curl -I https://wave-acvp-cloud.site/demo
curl -sS -D - -o /dev/null -H 'Range: bytes=0-1023' \
  https://wave-acvp-cloud.site/media/wave-defense-demo.mp4
```

播放器加载失败时会显示重试按钮，并始终提供「直接打开视频」链接。
