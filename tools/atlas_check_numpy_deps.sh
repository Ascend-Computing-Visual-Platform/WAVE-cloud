#!/usr/bin/env bash
set +e

for pkg in python3-pkg-resources libblas3 liblapack3 libc6 python3 python3.10; do
  echo "=== $pkg ==="
  dpkg -s "$pkg" 2>/dev/null | grep -E '^(Package|Status|Version):' || echo "missing"
done
