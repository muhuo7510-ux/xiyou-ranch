#!/usr/bin/env bash
# 构建并把 web-build 推到 gh-pages，供 GitHub Pages 托管
set -euo pipefail
cd "$(dirname "$0")/.."
GITHUB_PAGES=1 npm run build
WORKDIR="$(mktemp -d)"
cleanup() { rm -rf "$WORKDIR"; }
trap cleanup EXIT
cp -a web-build/. "$WORKDIR/"
# 避免 Jekyll 忽略以下划线开头的资源
touch "$WORKDIR/.nojekyll"
git -C "$WORKDIR" init -q
git -C "$WORKDIR" checkout -q -b gh-pages
git -C "$WORKDIR" add -A
git -C "$WORKDIR" -c user.name="Grok Bot" -c user.email="bot@local" commit -qm "Deploy GitHub Pages"
git -C "$WORKDIR" remote add origin "$(git remote get-url origin)"
git -C "$WORKDIR" push -f origin gh-pages
echo "pushed gh-pages → https://muhuo7510-ux.github.io/xiyou-ranch/"
