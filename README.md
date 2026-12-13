# 点开就关注

封面让人点开，片尾让人关注。

一张本人照片，做三件事：

1. **表情人像**：生成 8 张 YouTube 风格的大表情人像（指向你、惊讶、思考……）。
2. **视频封面**：每期输入标题，深色、亮色六种版式，每种三个尺寸（16:9、9:16、3:4）。亮色版式会自动抠出人像（本地 MODNet 模型）。不调生图接口，不花钱。
3. **批量片尾**：填上各平台的账号名，一次做好抖音、视频号、小红书、B站、YouTube、X 的引导关注片尾视频。

Upload one photo, get 8 YouTube-style thumbnail portraits, make titled video covers (six dark and light layouts, three aspect ratios, with automatic background removal), download everything as one zip, and batch-render "follow me" end cards for Douyin, WeChat Channels, Xiaohongshu, Bilibili, YouTube and X.

![点开就关注](public/og.png)

## 能做什么

传完照片会进入工作台，分三步走，顶部标签随时切换：

1. **表情包**：8 张表情四列大图展示，点图看大图，每张都能单独下载。
2. **做封面**：填标题、标红的词和小标签，选一个表情，几秒出图。
3. **做片尾**：填账号名，选平台和每个平台用的表情，一键出片。

做封面和做片尾都分成填写页和结果页。生成完自动进结果页，结果占满整行。想改就点「← 改标题」或「← 改设置」回去，没重新生成也能切回上次的结果。再次打开工作台，会停在你做到的那一步。

- **YouTube 风格封面表情**：指向你、点赞、惊讶、思考、大笑、挥手、比心、嘘，外加一张头像。做封面直接用，片尾也用这组表情。
- **每期回来做封面**：一次出六种版式，每种三个尺寸，三个尺寸等高并排，方便对比挑选。
  - 深色三种：左字右人、人物居中、红块重点。
  - 亮色三种：红底大字、米白杂志、黄底黑块。亮色版式会用本地模型自动抠出人像，边缘去掉原背景的颜色。
  - 尺寸：16:9（B站、YouTube、X）、9:16（抖音、视频号）、3:4（小红书）。
  - 不调生图接口，不占生成次数。表情保留 30 天，期间随时回来做下一期。
- **每个平台的动作都不一样**：抖音点关注，视频号转给朋友，小红书先收藏，B站一键三连，YouTube 订阅加小铃铛，X 点赞、转帖、收藏。
- **竖版横版一次出齐**：抖音、视频号、小红书是 1080×1920，B站、YouTube、X 是 1920×1080，每条 5–7 秒，带点击音效。
- **可选口播**：填上自己的 Fish Audio 密钥，再传一段 10–60 秒的录音，就会用你的声音念片尾，另出一份有口播版。克隆的声音用完就删。
- **全部打包下载**：工作台顶部常驻一个按钮，把表情、封面、片尾视频分三个文件夹打成一个压缩包，做了什么就打什么。压缩包用你的账号名命名，比如「得否-表情封面片尾.zip」。中文文件名标了 UTF-8，Windows 解压也不会乱码。
- **成片页可以直接分享**：片尾视频和表情都能单独下载，也能全部打包下载。

## 自己部署

需要 Docker，和一个 OpenAI API 密钥（生成表情用）。

```bash
git clone https://github.com/wangdefou-dev/click-follow.git
cd click-follow
cp .env.example .env          # 填上 OPENAI_API_KEY
docker build -t endcard-studio:latest .
docker compose up -d          # 打开 http://127.0.0.1:4390
```

不用 Docker 的话，要先装好 Node.js 22.13 以上和 ffmpeg：

```bash
npm install
npm run setup                 # 下载思源黑体、抠图模型，合成音效
npm run dev
```

本地调试可以不调 OpenAI：把 `point.png`、`thumb.png`……`avatar.png` 放进一个目录，在 `.env` 里写 `MOCK_IMAGES_DIR=那个目录`。

## 配置

都在 `.env` 里，见 [.env.example](.env.example)。常用的几个：

- `OPENAI_IMAGE_MODEL`、`OPENAI_IMAGE_QUALITY`：生图模型和质量。模型不支持透明背景时，会自动改成和片尾同色的纯色背景。
- `PER_IP_DAILY`、`GLOBAL_DAILY`：每个 IP 每天、全站每天能生成几次表情，用来控制生图费用。
- `PER_IP_TOTAL`：每个 IP 总共能免费生成几次，不按天重置；填了就代替 `PER_IP_DAILY`。
- `QUOTA_FREE_IPS`：不限次数的 IP，逗号分隔，自己测试用。
- `CONTACT_NAME`、`CONTACT_URL`：次数用完后提示「想多试几次，可以联系 XX」，留空不提示。
- `FACE_RETAIN_DAYS`：表情和封面保留几天，默认 30。
- `RETAIN_DAYS`：片尾视频保留几天，默认 7。原照片在表情生成完就删除。
- `TURNSTILE_SITE_KEY`、`TURNSTILE_SECRET_KEY`：可选，Cloudflare 人机验证。

每次生成会调用 9 次图像编辑接口（8 个表情加 1 张头像），费用按你选的模型和质量计算。

## 改样式、加平台

- 平台文案、动作、点击时间、口播稿：`server/platforms.js`
- 片尾版式和动画：`server/template.js`（HyperFrames 合成页，GSAP 动画）
- 表情种类和生图提示词：`server/platforms.js` 的 `FACES`、`server/openai.js`
- 封面版式、配色和尺寸：`server/cover.js` 的 `TEMPLATES`、`THEME`、`RATIOS`
- 抠图：`server/matte.js`，模型由 `scripts/fetch-model.mjs` 下载并校验

## 致谢与许可

代码以 MIT 许可发布。渲染用 [HyperFrames](https://github.com/heygen-com/hyperframes)（Apache-2.0），动画用 [GSAP](https://gsap.com)，字体是思源黑体 Noto Sans SC（SIL OFL 1.1），抠图用 [MODNet](https://github.com/ZHKKKe/MODNet)（Apache-2.0，ONNX 版来自 Xenova/modnet，用 onnxruntime-node 运行），音效由 `scripts/make-sfx.sh` 用 ffmpeg 合成。

作者：得否
