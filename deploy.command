#!/bin/bash
set -e
cd "$(dirname "$0")"
if ! command -v npm >/dev/null && [ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]; then
  source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
fi
if ! command -v npm >/dev/null; then
  echo "请先安装 Node.js 22 或 24，再重新打开此文件。"
  exit 1
fi
if [ ! -x node_modules/.bin/vite ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  npm ci
fi
echo "正在测试并构建余烬荒野。首次发布请在浏览器中授权 Cloudflare。"
npm run deploy -- "$@"
if [ "$#" -eq 0 ]; then
  read -r -p "发布完成。请复制上方的 workers.dev 网址，按回车退出。" _
fi
