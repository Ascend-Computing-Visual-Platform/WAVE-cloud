#!/usr/bin/env bash
set +e

for pkg in python3-pythran libgcc-s1 libgfortran5 liblbfgsb0 libstdc++6 python3-scipy; do
  echo "=== $pkg ==="
  dpkg -s "$pkg" 2>/dev/null | grep -E '^(Package|Status|Version):' || echo "missing"
done
