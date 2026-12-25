// Renders the app icon candidates: node .scratch/igo/icons/render.mjs
import { chromium } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";

const out = new URL("./", import.meta.url);

const tile = (fill) =>
  `<rect x="16" y="16" width="480" height="480" rx="108" fill="${fill}"/>`;
const linear = (id, a, b) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
const radial = (id, a, b, c) =>
  `<radialGradient id="${id}" cx=".36" cy=".3" r=".75"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`;
const stones =
  radial("k", "#6b7075", "#1d2024", "#07080a") +
  radial("w", "#ffffff", "#f1ede2", "#c4bdab");
const stone = (x, y, r, c, shadow = 0.35) =>
  `<circle cx="${x + r * 0.08}" cy="${y + r * 0.14}" r="${r}" fill="#000" opacity="${shadow}"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${c})"/>`;

export const icons = [
  {
    id: "A-kaya",
    name: "A 榧木棋盤",
    note: "木紋盤角加兩顆立體棋子，一眼就是圍棋",
    body: `<defs>${stones}${linear("bg", "#f0c97c", "#c98f43")}</defs>
      ${tile("url(#bg)")}
      <g stroke="#5a3a17" stroke-width="10" stroke-linecap="round" fill="none">
        <path d="M176 16V496M336 16V496M16 176H496M16 336H496"/>
      </g>
      ${stone(176, 176, 104, "k")}${stone(336, 336, 104, "w")}`,
  },
  {
    id: "B-duo",
    name: "B 黑白雙子",
    note: "最簡約，兩顆大棋子交疊，小尺寸最清楚",
    body: `<defs>${stones}${linear("bg", "#2f6f68", "#103532")}</defs>
      ${tile("url(#bg)")}
      ${stone(316, 316, 132, "w")}${stone(202, 202, 132, "k", 0.3)}`,
  },
  {
    id: "C-enso",
    name: "C 墨圓朱印",
    note: "和紙、一筆墨圓、一點朱紅，偏書法風",
    body: `${tile("#f3ecdc")}
      <path fill="#1c1b19" d="M356 112C318 84 270 74 222 84C132 104 74 176 76 264C78 364 160 440 262 438C364 436 440 358 438 260C437 220 424 184 402 156C398 162 391 167 382 170C397 196 404 224 403 255C402 328 342 386 266 388C186 390 124 336 118 262C112 188 158 128 230 114C270 107 310 112 344 130C345 122 349 116 356 112Z"/>
      <circle cx="256" cy="260" r="66" fill="#c63d2b"/>`,
  },
  {
    id: "D-wei",
    name: "D 「圍」字印章",
    note: "朱底白字，中文辨識度高",
    body: `<defs>${linear("bg", "#d4503a", "#9c2a1c")}</defs>
      ${tile("url(#bg)")}
      <rect x="52" y="52" width="408" height="408" rx="78" fill="none" stroke="#fbf1de" stroke-width="12"/>
      <text x="256" y="262" text-anchor="middle" dominant-baseline="central" font-family="DFKai-SB, 'BiauKai', serif" font-size="320" fill="#fbf1de" stroke="#fbf1de" stroke-width="7">圍</text>`,
  },
  {
    id: "E-atari",
    name: "E 叫吃",
    note: "三黑圍一白，講「圍」的棋形，扁平幾何",
    body: `${tile("#1e2533")}
      <path d="M256 70V442M70 256H442" stroke="#56627a" stroke-width="12" stroke-linecap="round"/>
      <circle cx="256" cy="256" r="70" fill="#f7f4ea"/>
      <g fill="#05070b" stroke="#8fa0c2" stroke-width="10">
        <circle cx="256" cy="114" r="66"/><circle cx="114" cy="256" r="66"/><circle cx="256" cy="398" r="66"/>
      </g>
      <circle cx="398" cy="256" r="60" fill="none" stroke="#ffb547" stroke-width="16" stroke-dasharray="30 17"/>`,
  },
  {
    id: "F-ai",
    name: "F AI 分析",
    note: "棋子外圈勝率環，呼應 KataGo 分析功能",
    body: `<defs>${stones}${linear("bg", "#232b3a", "#0b0f17")}${linear("arc", "#8df5d2", "#3aa6ff")}</defs>
      ${tile("url(#bg)")}
      <circle cx="256" cy="256" r="174" fill="none" stroke="#2c3649" stroke-width="40"/>
      <circle cx="256" cy="256" r="174" fill="none" stroke="url(#arc)" stroke-width="40" stroke-linecap="round" pathLength="100" stroke-dasharray="68 100" transform="rotate(-90 256 256)"/>
      ${stone(256, 256, 112, "w", 0.5)}`,
  },
];

const svg = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">${body}</svg>`;

const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 512, height: 512 } });

for (const icon of icons) {
  await writeFile(new URL(`${icon.id}.svg`, out), svg(icon.body));
  await page.setContent(`<body style="margin:0">${svg(icon.body)}</body>`);
  await page.screenshot({
    path: new URL(`${icon.id}.png`, out).pathname.slice(1),
    omitBackground: true,
  });
}

// Comparison sheet with taskbar-sized previews on dark and light backgrounds.
const current = await readFile(new URL("../../../build/icon.png", out));
const png = async (id) =>
  `data:image/png;base64,${(await readFile(new URL(`${id}.png`, out))).toString("base64")}`;
const card = (src, name, note) => {
  const small = (bg) =>
    `<div style="display:flex;gap:14px;align-items:center;justify-content:center;background:${bg};padding:10px;border-radius:8px">${[48, 32, 16].map((s) => `<img src="${src}" width="${s}" height="${s}">`).join("")}</div>`;
  return `<div style="background:#2a2f36;border-radius:14px;padding:18px;text-align:center">
    <img src="${src}" width="220" height="220">
    <h3 style="margin:10px 0 4px">${name}</h3><p style="margin:0 0 12px;color:#aab3bf;font-size:13px;min-height:34px">${note}</p>
    <div style="display:grid;gap:6px">${small("#1b1b1b")}${small("#e8e8e8")}</div></div>`;
};
const cards = await Promise.all(
  icons.map(async (i) => card(await png(i.id), i.name, i.note)),
);
cards.push(
  card(
    `data:image/png;base64,${current.toString("base64")}`,
    "（目前的圖示）",
    "對照用",
  ),
);
await page.setViewportSize({ width: 1180, height: 600 });
await page.setContent(
  `<body style="margin:0;padding:20px;background:#171a1f;color:#eee;font-family:'Microsoft JhengHei',sans-serif"><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px">${cards.join("")}</div></body>`,
);
await page.screenshot({
  path: new URL("sheet.png", out).pathname.slice(1),
  fullPage: true,
});
await browser.close();
