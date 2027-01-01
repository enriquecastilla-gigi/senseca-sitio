/* Background film (light version): 330-odd WebP frames in packs of 15, drawn on
   a canvas and driven by the scroll. film/index.json says where each frame sits
   on the scroll (pos) and which neighbours may be blended (blend = 1, only
   where the picture barely moves and never across a cut). */
const STATIC_HERO = matchMedia("(max-width: 768px), (hover: none), (prefers-reduced-motion: reduce)");
const story = document.querySelector("#inicio");
const progress = () => {
  const r = story.getBoundingClientRect();
  return Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
};
const film = document.querySelector("#film"), ctx = film.getContext("2d", { alpha: false });
let F = 0, W = 0, H = 0, pos = [], blend = "", imgs = [];
let cur = 0, drawn = "";
const frameAt = (p) => { let a = 0, b = F - 1; while (a < b) { const m = (a + b + 1) >> 1; if (pos[m] <= p) a = m; else b = m - 1; } return a; };
const nearest = (i) => { for (let k = 0; k < F; k++) { if (imgs[i - k]) return i - k; if (imgs[i + k]) return i + k; } return -1; };
function draw() {
  const target = progress();
  cur += (target - cur) * 0.28;
  if (Math.abs(target - cur) < 0.0001) cur = target;
  const a = frameAt(cur), b = Math.min(F - 1, a + 1);
  const t = b > a ? (cur - pos[a]) / (pos[b] - pos[a]) : 0;
  let one = t < 0.5 ? a : b, mix = 0;
  if (blend[a] === "1" && imgs[a] && imgs[b] && t > 0.04 && t < 0.96) { one = a; mix = t; }
  one = nearest(one);
  if (one < 0) return;
  const key = one + ":" + mix.toFixed(2);
  if (key === drawn) return;
  drawn = key;
  ctx.globalAlpha = 1; ctx.drawImage(imgs[one], 0, 0, W, H);
  if (mix) { ctx.globalAlpha = mix; ctx.drawImage(imgs[b], 0, 0, W, H); ctx.globalAlpha = 1; }
}
async function init() {
  if (STATIC_HERO.matches) return;
  let idx;
  try { idx = await (await fetch("film/index.json")).json(); } catch { return; }
  ({ frames: F, w: W, h: H, pos, blend } = idx);
  imgs = new Array(F); film.width = W; film.height = H;
  const per = idx.per, pending = new Set(idx.chunks.keys());
  let ready = false;
  const pick = () => {                       // first pack first, then whatever the visitor is looking at
    if (pending.has(0)) { pending.delete(0); return 0; }
    const here = frameAt(progress()) / per - 0.4;
    let best = -1, bd = 1e9;
    for (const c of pending) { const d = Math.abs(c - here); if (d < bd) { bd = d; best = c; } }
    pending.delete(best);
    return best;
  };
  const load = async () => {
    for (let c = pick(); c >= 0; c = pick()) {
      try {
        const res = await fetch(`film/c${String(c).padStart(2, "0")}.webp`);
        if (!res.ok) throw 0;
        const buf = await res.arrayBuffer();
        let off = 0;
        for (const [j, len] of idx.chunks[c].entries()) {
          imgs[c * per + j] = await createImageBitmap(new Blob([buf.slice(off, off + len)], { type: "image/webp" }));
          off += len;
        }
        drawn = "";
      } catch { if (c === 0) { pending.clear(); return; } }
      if (!ready && imgs[0]) { ready = true; draw(); document.body.classList.add("video-ready"); load(); load(); }
    }
    if (imgs.filter(Boolean).length === F) document.body.dataset.filmAll = "1";
  };
  load();
  const loop = () => { draw(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
if (document.readyState === "complete") init(); else addEventListener("load", init, { once: true });
