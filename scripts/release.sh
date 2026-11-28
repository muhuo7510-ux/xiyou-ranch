#!/usr/bin/env bash
# 产出单文件 html：release/xiyou-ranch.html（可直接双击打开）
set -e
cd "$(dirname "$0")/.."
npm run single
cp web-build-single/index.html release/xiyou-ranch.html
ls -la release/xiyou-ranch.html
