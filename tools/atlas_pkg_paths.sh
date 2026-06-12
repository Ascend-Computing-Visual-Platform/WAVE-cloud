#!/usr/bin/env bash
set +e
apt-cache show libimagequant0 libraqm0 python3-olefile python3-pil | grep -E '^(Package|Version|Filename|Size):'
