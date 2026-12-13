# 片尾工坊：默认在 bos 上原生构建（scripts/deploy.sh），也可 --local 在 Mac 构建后上传
FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
      ffmpeg zip ca-certificates fonts-noto-cjk \
    && rm -rf /var/lib/apt/lists/*
# 渲染用 chrome-headless-shell（Playwright 的构建同时有 x86 和 ARM 版）
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN npx -y playwright@1.66.0 install --with-deps chromium-headless-shell \
    && ln -s "$(find /ms-playwright -type f \( -name headless_shell -o -name chrome-headless-shell \) | head -1)" /usr/local/bin/headless-shell \
    && rm -rf /var/lib/apt/lists/* /root/.npm
WORKDIR /app
ENV NODE_ENV=production HOME=/home/node HYPERFRAMES_BROWSER_PATH=/usr/local/bin/headless-shell HYPERFRAMES_NO_TELEMETRY=1 DO_NOT_TRACK=1
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && rm -rf node_modules/onnxruntime-node/bin/napi-v*/darwin node_modules/onnxruntime-node/bin/napi-v*/win32 && mkdir -p /data && chown -R node:node /app /data
USER node
COPY --chown=node:node . .
RUN node scripts/fetch-font.mjs && node scripts/fetch-model.mjs && sh scripts/make-sfx.sh >/dev/null
ENV HOST=0.0.0.0 PORT=4390 DATA_DIR=/data
EXPOSE 4390
CMD ["node", "server/index.js"]
