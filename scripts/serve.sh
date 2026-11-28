#!/usr/bin/env bash
# 后台常驻本地服务（构建后的静态站点，端口 5173）。用法：bash scripts/serve.sh
cd "$(dirname "$0")/.."
npm run build >/dev/null 2>&1
if [ -f .server.pid ] && kill -0 "$(cat .server.pid)" 2>/dev/null; then kill "$(cat .server.pid)"; fi
nohup python3 -m http.server 5173 --bind 0.0.0.0 --directory web-build > server.log 2>&1 &
echo $! > .server.pid
echo "serving http://localhost:5173/ (pid $(cat .server.pid))"
