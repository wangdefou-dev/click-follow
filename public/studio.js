// 工作台：等表情生成、填平台信息、出片、看结果
(() => {
  const { id, faces, plats, ratios, tpls, videoDays } = window.JOB;
  const token = localStorage.getItem("ec-" + id) || "";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const img = (f) => `/files/${id}/faces/${f}.png`;
  const statusEl = $("#status"), facesEl = $("#faces"), form = $("#cfg"), err = $("#err");
  const DEFAULT_FACE = { douyin: "point", shipinhao: "wave", xiaohongshu: "heart", bilibili: "thumb", youtube: "laugh", x: "point" };
  const state = Object.fromEntries(plats.map((p) => [p.id, { on: true, name: "", desc: "", face: DEFAULT_FACE[p.id] || "point", touched: {} }]));
  let built = false, last = "";

  const status = (html, spin) => (statusEl.innerHTML = (spin ? '<span class="spin"></span>' : "") + `<span>${html}</span>`);

  function drawFaces(got) {
    const key = got.join();
    if (key === last) return;
    last = key;
    facesEl.innerHTML = faces.filter((f) => got.includes(f.id)).map((f) =>
      `<div class="face"><img class="zoom" src="${img(f.id)}?v=${got.length}" alt="${esc(f.label)}" width="512" height="512"><span>${esc(f.label)}</span><a class="chip" href="${img(f.id)}" download="表情-${esc(f.label)}.png">下载</a></div>`).join("");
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
    $("#endSeen").hidden = true;
    $("#result").innerHTML = '<p class="res-wait"><span class="spin"></span>正在出片，做好会自动显示在这里</p>';
    view("end", "res", true);
    poll();
  });
  const fail = (m) => { err.textContent = m; err.hidden = false; };

  // ---------- 封面 ----------
  let coverBuilt = false, coverFace = "think";
  function drawCovers(c) {
    if (!c?.files?.length) return;
    const f = (name) => `/files/${id}/covers/${name}?v=${c.v}`;
    const base = c.title.replace(/\s+/g, " ").replace(/[\\/:*?"<>|]/g, "").slice(0, 20);
    const has = new Set(c.files.map((x) => x.tpl));
    $("#cvOut").innerHTML = tpls.filter((t) => has.has(t.id)).map((t) => `<h3 class="cv-h">${esc(t.label)}<small>${esc(t.tip)}</small></h3><div class="cv-row">` +
      ratios.map((r) => {
        const file = `${t.id}-${r.id}.jpg`;
        return `<div class="card" style="flex-grow:${(r.W / r.H).toFixed(4)}"><div class="hd"><b>${esc(r.label)}</b><span></span><a class="chip" href="${f(file)}" download="${esc(base)}-${esc(t.label)}-${esc(r.name)}.jpg">下载</a></div>` +
          `<img class="zoom" src="${f(file)}" alt="${esc(t.label)} ${esc(r.label)}" width="${r.W}" height="${r.H}" loading="lazy"><p class="use">${esc(r.use)}</p></div>`;
      }).join("") + "</div>").join("");
    $("#cvResT").textContent = `「${c.title.replace(/\s+/g, " ")}」的封面，点图看大图`;
    $("#cvSeen").hidden = false;
  }
  function buildCover(saved) {
    if (coverBuilt) return;
    coverBuilt = true;
    if (saved) {
      $("#cvTitle").value = saved.title; $("#cvMark").value = saved.mark || ""; $("#cvTag").value = saved.tag || "";
      coverFace = saved.face;
    }
    const pick = () => ($("#cvFace").innerHTML = faces.map((f) =>
      `<button type="button" data-face="${f.id}" aria-pressed="${f.id === coverFace}" title="${esc(f.label)}"><img src="${img(f.id)}" alt="${esc(f.label)}" width="56" height="56"></button>`).join(""));
    pick();
    $("#cvFace").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-face]");
      if (!b) return;
      coverFace = b.dataset.face;
      $("#cvFace").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    });
    drawCovers(saved);
    $("#coverForm").hidden = false;
  }
  $("#coverForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const cvErr = $("#cvErr");
    cvErr.hidden = true;
    const body = { title: $("#cvTitle").value.trim(), mark: $("#cvMark").value.trim(), tag: $("#cvTag").value.trim(), face: coverFace };
    const bad = (m) => { cvErr.textContent = m; cvErr.hidden = false; };
    if (!body.title) return bad("先填封面标题");
    if (body.mark && !body.title.replace(/\n/g, "").includes(body.mark)) return bad("标红的词要和标题里的字一模一样");
    $("#cvGo").disabled = true; $("#cvState").innerHTML = '<span class="spin"></span>正在出图，几秒就好';
    const r = await fetch(`/api/jobs/${id}/cover`, { method: "POST", headers: { "x-job-token": token, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({ error: `服务器出错了（${r.status}），稍后再试` }));
    $("#cvGo").disabled = false; $("#cvState").textContent = "";
    if (!r.ok) return bad(j.error || "封面生成失败");
    drawCovers(j);
    zipText(j);
    view("cover", "res", true);
  });

  // 全部打包按钮：写明里面有什么
  let zipCover = null, zipOuts = [];
  function zipText(cover, outs) {
    if (cover !== undefined) zipCover = cover;
    if (outs) zipOuts = outs;
    const parts = [`${faces.length} 表情`];
    if (zipCover?.files?.length) parts.push(`${zipCover.files.length} 封面`);
    if (zipOuts.length) parts.push(`${zipOuts.length} 视频`);
    $("#allZip").innerHTML = `全部打包下载<small>${parts.join(" · ")}</small>`;
  }

  // ---------- 两步：做封面 / 做片尾；每步分「填写」和「结果」两页 ----------
  let cur = "faces";
  const views = { cover: "set", end: "set" };
  const toTop = () => $("#stepRow").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  function show() {
    $("#stepTabs").querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", b.dataset.step === cur));
    $("#paneFaces").hidden = cur !== "faces";
    $("#paneCover").hidden = cur !== "cover";
    $("#paneEnd").hidden = cur !== "end";
    $("#coverForm").hidden = views.cover !== "set"; $("#cvRes").hidden = views.cover !== "res";
    form.hidden = views.end !== "set"; $("#endRes").hidden = views.end !== "res";
  }
  function step(name, scroll) { cur = name; show(); if (scroll) toTop(); }
  function view(name, v, scroll) { cur = name; views[name] = v; show(); if (scroll) toTop(); }
  $("#stepTabs").addEventListener("click", (e) => { const b = e.target.closest("button[data-step]"); if (b) step(b.dataset.step); });
  document.addEventListener("click", (e) => {
    const g = e.target.closest("[data-goto]"); if (g) return step(g.dataset.goto, true);
    const v = e.target.closest("[data-view]"); if (v) { const [n, w] = v.dataset.view.split(":"); view(n, w, true); }
  });
  let stepped = false;

  async function poll() {
    const r = await fetch(`/api/jobs/${id}`, { headers: { "x-job-token": token } });
    if (!r.ok) return status("这组表情已过期，<a href='/'>重新上传</a>");
    const j = await r.json();
    drawFaces(j.faces);
    if (j.stage === "faces") { status(`正在生成封面表情 ${j.faces.length}/${j.total}，大约需要一两分钟，可以先别关页面`, true); return setTimeout(poll, 3000); }
    if (j.stage === "faces_failed") return status(esc(j.error) + " <a href='/'>重新上传</a>");
    if (!j.own) return status("这组表情是在别的浏览器生成的，只能在原来的浏览器里做封面和片尾。");
    const until = new Date(j.expires), keep = `${until.getMonth() + 1} 月 ${until.getDate()} 日`;
    buildCover(j.cover);
    buildForm(j.settings);
    if (!stepped) { // 第一次进来：在出片或已有片尾就直接停在第二步
      stepped = true;
      $("#stepRow").hidden = false;
      if (j.cover?.files?.length) views.cover = "res";
      if (j.stage === "rendering" || j.stage === "done") views.end = "res";
      $("#facesTip").hidden = $("#facesNext").hidden = false;
      // 第一次进来停在做到的最后一步
      step(j.stage === "rendering" || j.stage === "done" || j.stage === "render_failed" || location.hash === "#end" ? "end" : j.cover?.files?.length || location.hash === "#cover" ? "cover" : "faces");
    }
    $("#left").textContent = `这组表情还能出 ${j.rendersLeft} 次片尾`;
    zipText(j.cover, j.stage === "done" ? j.outputs : []);
    const nm = (j.settings?.platforms?.find((p) => p.name)?.name || "").replace(/[\\/:*?"<>|\s]+/g, "").slice(0, 24);
    if (nm) $("#allZip").download = `${nm}-表情封面片尾.zip`;
    $("#go").disabled = j.stage === "rendering" || j.rendersLeft <= 0;
    if (j.stage === "rendering") {
      status(esc(j.progress || "正在出片"), true);
      $("#result").innerHTML = `<p class="res-wait"><span class="spin"></span>${esc(j.progress || "正在出片")}，做好会自动显示在这里</p>`;
      $("#endResT").textContent = "";
      return setTimeout(poll, 2500);
    }
    if (j.stage === "render_failed") { status(esc(j.error)); fail(j.error); if (views.end === "res") view("end", "set"); return; }
    if (j.stage === "done") {
      status(`片尾做好了，${videoDays} 天内有效，过期前记得下载。`);
      const html = await fetch(`/s/${id}`).then((r) => r.text());
      const box = new DOMParser().parseFromString(html, "text/html").querySelector("main .wrap");
      box.querySelector("h1")?.remove(); box.querySelector("p.muted")?.remove();
      box.querySelector('a[href$="all.zip"]')?.closest(".bar")?.remove(); // 顶部已有全部打包
      const fh = [...box.querySelectorAll("h2")].find((h) => h.textContent.startsWith("表情")); // 表情在第一步看
      if (fh) { fh.nextElementSibling?.remove(); fh.remove(); }
      $("#result").innerHTML = box.innerHTML;
      $("#endResT").innerHTML = `<a href="/s/${id}">打开成片页</a>，这个链接可以直接发给别人`;
      $("#endSeen").hidden = false;
      return;
    }
    status(`表情做好了，保存到 ${keep}。收藏这个页面，以后每期视频都能回来做封面。`);
  }
  poll();
})();
