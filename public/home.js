// 首页：选照片、上传、跳转到工作台
(() => {
  const form = document.getElementById("up"), drop = document.getElementById("drop"), input = form.photo, err = document.getElementById("err");
  const show = (f) => {
    if (!f) return;
    const url = URL.createObjectURL(f);
    document.getElementById("dropText").innerHTML = `<img src="${url}" alt="已选照片"><br><span class="muted small">点这里换一张</span>`;
  };
  input.addEventListener("change", () => show(input.files[0]));
  ["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", (e) => { if (e.dataTransfer.files[0]) { input.files = e.dataTransfer.files; show(input.files[0]); } });
  // 上传前在浏览器里缩到最长边 2048px 再转 JPEG：手机原图动辄几十 MB，生图用不到这么大
  const shrink = async (f) => {
    try {
      const bmp = await createImageBitmap(f, { imageOrientation: "from-image" });
      const k = Math.min(1, 2048 / Math.max(bmp.width, bmp.height));
      if (k === 1 && f.size < 4 * 1024 * 1024) { bmp.close(); return f; }
      const cv = document.createElement("canvas");
      cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
      cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
      bmp.close();
      const blob = await new Promise((ok) => cv.toBlob(ok, "image/jpeg", 0.92));
      return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : f;
    } catch { return f; }
  };
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    err.hidden = true;
    const btn = form.querySelector("button");
    btn.disabled = true; btn.textContent = "上传中…";
    try {
      const fd = new FormData(form);
      if (input.files[0]) fd.set("photo", await shrink(input.files[0]));
      const r = await fetch("/api/jobs", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({ error: r.status === 413 ? "照片太大了，换一张小一点的试试" : `服务器出错了（${r.status}），稍后再试` }));
      if (!r.ok) throw new Error(j.error || "上传失败");
      localStorage.setItem("ec-" + j.id, j.token);
      location.href = "/j/" + j.id;
    } catch (x) {
      err.textContent = x.message; err.hidden = false;
      btn.disabled = false; btn.textContent = "生成表情";
      if (window.turnstile) turnstile.reset();
    }
  });
})();
