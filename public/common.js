// 点图（或带 data-zoom 的按钮）放大，Esc 或点任意处关闭
(() => {
  const lb = document.getElementById("lb"), li = lb && lb.querySelector("img");
  if (!lb) return;
  const open = (src) => { li.src = src; lb.hidden = false; };
  document.addEventListener("click", (e) => {
    const z = e.target.closest("[data-zoom]");
    if (z) return open(z.dataset.zoom);
    const i = e.target.closest("img.zoom"); if (i) open(i.src);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") lb.hidden = true;
    const i = e.target.closest && e.target.closest("img.zoom");
    if (i && e.key === "Enter") open(i.src);
  });
  lb.addEventListener("click", () => (lb.hidden = true));
  new MutationObserver(() => document.querySelectorAll("img.zoom:not([tabindex])").forEach((i) => (i.tabIndex = 0)))
    .observe(document.body, { childList: true, subtree: true });
})();
