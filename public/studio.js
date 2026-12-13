// 工作台：等表情生成、填平台信息、出片、看结果
(() => {
  const { id, faces, plats } = window.JOB;
  const token = localStorage.getItem("ec-" + id) || "";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const img = (f) => `/files/${id}/faces/${f}.png`;
  const statusEl = $("#status"), facesEl = $("#faces"), form = $("#cfg"), err = $("#err");
  const DEFAULT_FACE = { douyin: "point", shipinhao: "wave", xiaohongshu: "heart", bilibili: "thumb", youtube: "laugh", x: "point" };
  const state = Object.fromEntries(plats.map((p) => [p.id, { on: true, name: "", desc: "", face: DEFAULT_FACE[p.id] || "point", touched: {} }]));
  let built = false, last = "";

  const status = (html, spin) => (statusEl.innerHTML = (spin ? '<span class="spin"></span>' : "") + html);

  function drawFaces(got) {
    const key = got.join();
    if (key === last) return;
    last = key;
    facesEl.innerHTML = faces.filter((f) => got.includes(f.id)).map((f) =>
      `<div class="face"><img class="zoom" src="${img(f.id)}?v=${got.length}" alt="${esc(f.label)}" width="512" height="512"><span>${esc(f.label)}</span></div>`).join("");
  }

  function buildForm(saved) {
    if (built) return;
    built = true;
    if (saved) {
      plats.forEach((p) => (state[p.id].on = false));
      saved.platforms.forEach((s) => Object.assign(state[s.id], { on: true, name: s.name, desc: s.desc, face: s.face }));
      $("#spoken").value = saved.spoken || "";
    }
    $("#plats").innerHTML = plats.map((p) => {
      const s = state[p.id];
      return `<div class="plat${s.on ? "" : " off"}" data-id="${p.id}">
        <label class="t"><input type="checkbox" ${s.on ? "checked" : ""}>${esc(p.label)} <small>${p.orient === "v" ? "竖版" : "横版"}</small></label>
        <label class="field"><span>账号名</span><input data-k="name" maxlength="24" value="${esc(s.name)}"></label>
        <label class="field"><span>第二行</span><input data-k="desc" maxlength="40" value="${esc(s.desc)}"></label>
        <span class="field"><span>用哪个表情</span></span>
        <div class="pick">${faces.map((f) => `<button type="button" data-face="${f.id}" aria-pressed="${f.id === s.face}" title="${esc(f.label)}"><img src="${img(f.id)}" alt="${esc(f.label)}" width="40" height="40"></button>`).join("")}</div>
      </div>`;
    }).join("");
    $("#plats").addEventListener("input", (e) => {
      const card = e.target.closest(".plat"), s = state[card.dataset.id];
      if (e.target.type === "checkbox") { s.on = e.target.checked; card.classList.toggle("off", !s.on); return; }
      s[e.target.dataset.k] = e.target.value; s.touched[e.target.dataset.k] = true;
    });
    $("#plats").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-face]");
      if (!b) return;
      const card = b.closest(".plat");
      state[card.dataset.id].face = b.dataset.face;
      card.querySelectorAll("button[data-face]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    });
    // 统一填写：没单独改过的平台跟着变
    [["#allName", "name"], ["#allDesc", "desc"]].forEach(([sel, k]) => $(sel).addEventListener("input", (e) => {
      document.querySelectorAll(".plat").forEach((card) => {
        const s = state[card.dataset.id];
        if (s.touched[k]) return;
        s[k] = e.target.value;
        card.querySelector(`input[data-k=${k}]`).value = e.target.value;
      });
    }));
    form.hidden = false;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    err.hidden = true;
    const list = plats.filter((p) => state[p.id].on).map((p) => ({ id: p.id, name: state[p.id].name.trim(), desc: state[p.id].desc.trim(), face: state[p.id].face }));
    if (!list.length) return fail("至少选一个平台");
    const miss = list.find((p) => !p.name);
    if (miss) return fail(`${plats.find((p) => p.id === miss.id).label}还没填账号名`);
    const fd = new FormData();
    fd.append("platforms", JSON.stringify(list));
    fd.append("spoken", $("#spoken").value);
    if ($("#fishKey").value.trim()) {
      if (!$("#sample").files[0]) return fail("加口播需要上传一段录音");
      fd.append("fishKey", $("#fishKey").value.trim());
      fd.append("sample", $("#sample").files[0]);
    }
    $("#go").disabled = true;
    const r = await fetch(`/api/jobs/${id}/render`, { method: "POST", headers: { "x-job-token": token }, body: fd });
    const j = await r.json().catch(() => ({ error: r.status === 413 ? "录音文件太大了，剪短一点再传" : `服务器出错了（${r.status}），稍后再试` }));
    if (!r.ok) { $("#go").disabled = false; return fail(j.error || "出片失败"); }
    $("#fishKey").value = "";
    poll();
  });
  const fail = (m) => { err.textContent = m; err.hidden = false; };

  async function poll() {
    const r = await fetch(`/api/jobs/${id}`, { headers: { "x-job-token": token } });
    if (!r.ok) return status("这组表情已过期，<a href='/'>重新上传</a>");
    const j = await r.json();
    drawFaces(j.faces);
    if (j.stage === "faces") { status(`正在生成封面表情 ${j.faces.length}/${j.total}，大约需要一两分钟，可以先别关页面`, true); return setTimeout(poll, 3000); }
    if (j.stage === "faces_failed") return status(esc(j.error) + " <a href='/'>重新上传</a>");
    if (!j.own) return status("这组表情是在别的浏览器生成的，只能在原来的浏览器里出片。");
    buildForm(j.settings);
    $("#left").textContent = `这组表情还能出 ${j.rendersLeft} 次片尾`;
    $("#go").disabled = j.stage === "rendering" || j.rendersLeft <= 0;
    if (j.stage === "rendering") { status(esc(j.progress || "正在出片"), true); return setTimeout(poll, 2500); }
    if (j.stage === "render_failed") { status(esc(j.error)); return; }
    if (j.stage === "done") {
      status(`片尾做好了。<a href="/s/${id}">打开成片页</a>，这个链接可以直接发给别人（7 天内有效）`);
      const html = await fetch(`/s/${id}`).then((r) => r.text());
      const box = new DOMParser().parseFromString(html, "text/html").querySelector("main .wrap");
      box.querySelector("h1")?.remove(); box.querySelector("p.muted")?.remove();
      $("#result").innerHTML = box.innerHTML; $("#result").hidden = false;
      return;
    }
    status("封面表情做好了，可以先下载；往下填各平台的账号名，接着做片尾。");
  }
  poll();
})();
