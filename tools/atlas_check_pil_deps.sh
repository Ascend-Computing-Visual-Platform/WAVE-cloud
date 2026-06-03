#!/usr/bin/env bash
set +e

for pkg in mime-support libfreetype6 libimagequant0 libjpeg8 liblcms2-2 libopenjp2-7 libraqm0 libtiff5 libwebp7 libwebpdemux2 libwebpmux3 libxcb1 zlib1g python3-olefile python3-pil; do
  echo "=== $pkg ==="
  dpkg -s "$pkg" 2>/dev/null | grep -E '^(Package|Status|Version):' || echo "missing"
done
