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
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    err.hidden = true;
    const btn = form.querySelector("button");
    btn.disabled = true; btn.textContent = "上传中…";
    try {
      const r = await fetch("/api/jobs", { method: "POST", body: new FormData(form) });
      const j = await r.json();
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
