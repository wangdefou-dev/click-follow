#!/usr/bin/env bash
# 片尾工坊部署：源码同步到 bos → 在 bos 上构建镜像 → 健康检查后切换，起不来自动退回旧版本。
# bos 是 amd64，原生构建比 Mac 模拟快，也省掉跨洋上传整个镜像。
# 构建限在专用 builder 里（最多 2 核、4G 内存），不影响线上服务。
# 用法：scripts/deploy.sh           在 bos 上构建（默认）
#       scripts/deploy.sh --local   Mac 本机构建再上传镜像
# 标签 bos-<git 短哈希>，工作区有没提交的改动时加 -dirty（没提交的改动也会一起构建，新建未跟踪的文件不会）。
# 演示视频 public/demo/ 不进仓库，单独从本机同步。
set -euo pipefail
cd "$(dirname "$0")/.."

HOST=bos
APP=/opt/endcard-studio
TAG="bos-$(git rev-parse --short HEAD)$(git diff --quiet HEAD || echo -dirty)"
MODE=remote
[ "${1:-}" = "--local" ] && MODE=local

if [ "$MODE" = remote ]; then
  echo "==> 同步源码到 ${HOST}"
  # stash create 会把没提交的改动做成一个临时提交，没有改动时为空，就用 HEAD。
  REV=$(git stash create || true); REV=${REV:-HEAD}
  SRC=$(mktemp -d); trap 'rm -rf "$SRC"' EXIT
  git archive --format=tar "$REV" | tar -x -C "$SRC"
  [ -d public/demo ] && mkdir -p "$SRC/public" && cp -R public/demo "$SRC/public/"
  # rsync 只传改过的文件；演示视频不变时几秒就传完。
  rsync -az --delete --checksum "$SRC"/ "$HOST":"$APP"/src/

  echo "==> 在 ${HOST} 上构建镜像 ${TAG}"
  ssh "$HOST" "set -e
    cd $APP/src
    docker buildx inspect endcard-builder >/dev/null 2>&1 || docker buildx create --name endcard-builder --driver docker-container \
      --driver-opt cpuset-cpus=2-3 --driver-opt memory=4g --driver-opt memory-swap=4g >/dev/null
    docker buildx build --builder endcard-builder --load -t endcard-studio:$TAG .
    # 构建缓存最多留 4GB。
    docker buildx prune --builder endcard-builder -f --max-used-space 4gb >/dev/null"
else
  echo "==> 本机构建镜像 ${TAG}（linux/amd64）"
  docker buildx build --platform linux/amd64 --load -t "endcard-studio:$TAG" .
  echo "==> 上传镜像到 ${HOST}"
  docker save "endcard-studio:$TAG" | gzip -1 | ssh "$HOST" 'gunzip | docker load'
fi

echo "==> 备份数据并切换"
ssh "$HOST" "set -e
  cd $APP
  B=$APP/backups/\$(date +%Y%m%d-%H%M%S)-$TAG; mkdir -p \$B
  cp .env \$B/
  sqlite3 data/endcard.db \".backup \$B/endcard.db\" 2>/dev/null || cp -a data/endcard.db* \$B/
  # 备份只留最近 5 份。
  ls -1dt backups/*/ | tail -n +6 | xargs -r rm -rf
  docker tag endcard-studio:latest endcard-studio:prev
  docker tag endcard-studio:$TAG endcard-studio:latest
  docker compose up -d
  ok=
  for i in \$(seq 1 30); do curl -fsS -o /dev/null http://127.0.0.1:4390/ && ok=1 && break; sleep 2; done
  if [ -z \"\$ok\" ]; then
    echo '!! 新版本没起来，退回上一版'
    docker tag endcard-studio:prev endcard-studio:latest
    docker compose up -d
    exit 1
  fi
  docker compose ps --format '{{.Name}}\t{{.Image}}\t{{.Status}}'
  curl -fsS -o /dev/null -w 'web %{http_code}\n' http://127.0.0.1:4390/
  # 旧的 bos-* 镜像只留最近 3 个（latest / prev 指向的不会被删）。
  docker images --format '{{.Tag}} {{.CreatedAt}}' endcard-studio | grep '^bos-' | sort -k2,3 -r | awk 'NR>3{print \"endcard-studio:\"\$1}' \
    | xargs -r docker rmi >/dev/null 2>&1 || true
  docker image prune -f >/dev/null 2>&1 || true"
echo "==> 完成：https://endcard.defou.ai/"
