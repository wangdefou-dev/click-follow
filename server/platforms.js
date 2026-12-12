// 表情和平台预设。改文案、加平台、调点击时间都在这里。

// 一组表情：id 也是文件名。prompt 只写动作和神态，通用要求在 openai.js 里
export const FACES = [
  { id: "point", label: "指向你", prompt: "big warm smile, pointing both index fingers straight at the camera, energetic and inviting" },
  { id: "thumb", label: "点赞", prompt: "confident smile, giving a thumbs-up with one hand near the chest" },
  { id: "wow", label: "惊讶", prompt: "genuinely amazed expression, eyebrows raised, mouth open in surprise, both hands near the cheeks" },
  { id: "think", label: "思考", prompt: "skeptical thinking expression, one eyebrow raised, hand on the chin, eyes glancing sideways" },
  { id: "laugh", label: "大笑", prompt: "laughing out loud, eyes squinting with joy, head tilted slightly back" },
  { id: "wave", label: "挥手", prompt: "friendly smile, waving hello with one open hand raised beside the face" },
  { id: "heart", label: "比心", prompt: "sweet smile, making a heart shape with both hands in front of the chest" },
  { id: "shh", label: "嘘", prompt: "playful secretive look, one index finger pressed to the lips, slight smirk" },
];
export const FACE_IDS = FACES.map((f) => f.id);

// t / tap：不带口播时，相对片尾开头的秒数。带口播时按语音分段自动对齐（见 voice）
// voice：口播分段，{n} 换成名字读法；cue 写在哪一段：tap=这一段说完时点关注，act0..=这一段里依次点亮
export const PLATFORMS = [
  {
    id: "douyin", label: "抖音", orient: "v", kicker: "觉得有用？", head: "点个<em>关注</em>", btn: "关注", done: "已关注",
    tap: 1.65, actions: [],
    voice: [{ text: "觉得有用，就点个关注。", tap: true }, { text: "我是{n}，我们下期见！" }],
  },
  {
    id: "shipinhao", label: "视频号", orient: "v", kicker: "觉得有用？", head: "点个<em>关注</em>", btn: "关注", done: "已关注",
    tap: 1.7, actions: [{ icon: "share", text: "转给朋友", t: 2.8 }],
    voice: [{ text: "觉得有用，就点个关注，", tap: true }, { text: "顺手转给用得上的朋友。", acts: [0.3] }, { text: "我是{n}，下期见！" }],
  },
  {
    id: "xiaohongshu", label: "小红书", orient: "v", kicker: "用的时候找得到", head: "先<em>收藏</em> 再关注", headSize: 112, btn: "关注", done: "已关注",
    tap: 2.6, actions: [{ icon: "star", text: "收藏", t: 1.1 }],
    voice: [{ text: "先收藏，用的时候找得到。", acts: [0.1] }, { text: "再点个关注，", tap: true }, { text: "我是{n}！" }],
  },
  {
    id: "bilibili", label: "B站", orient: "h", kicker: "觉得有用？", head: "来个<em>一键三连</em>", btn: "关注", done: "已关注",
    tap: 2.9, actions: [{ icon: "thumb", text: "点赞", t: 1.4 }, { icon: "coin", text: "投币", t: 1.65 }, { icon: "star", text: "收藏", t: 1.9 }],
    voice: [{ text: "觉得有用，就来个一键三连。", acts: [0.55, 0.7, 0.85] }, { text: "关注{n}，", tap: true }, { text: "我们下期见！" }],
  },
  {
    id: "youtube", label: "YouTube", orient: "h", kicker: "觉得有用？", head: "<em>订阅</em>频道", btn: "订阅", done: "已订阅",
    tap: 1.6, actions: [{ icon: "bell", text: "打开小铃铛", t: 2.8 }],
    voice: [{ text: "觉得有用，就订阅{n}，", tap: true }, { text: "记得打开小铃铛，", acts: [0.4] }, { text: "下期见！" }],
  },
  {
    id: "x", label: "X", orient: "h", kicker: "觉得有用？", head: "点个<em>关注</em>", btn: "关注", done: "已关注",
    tap: 1.6, actions: [{ icon: "heart", text: "点赞", t: 2.4 }, { icon: "repost", text: "转帖", t: 2.75 }, { icon: "bookmark", text: "收藏", t: 3.1 }],
    voice: [{ text: "觉得有用，就点个关注。", tap: true }, { text: "点赞、转帖、收藏，", acts: [0.05, 0.35, 0.65] }, { text: "我是{n}，我们下期见！" }],
  },
];
export const PLATFORM = Object.fromEntries(PLATFORMS.map((p) => [p.id, p]));
