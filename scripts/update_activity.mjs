import fs from "node:fs";
import path from "node:path";

const USERNAME = process.env.GH_USERNAME || "nandithshetty";
const OUT_PATH = path.resolve("assets/activity.svg");
const SANS = "-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',Helvetica,Arial,sans-serif";
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LEVEL_COLORS = ["#ebedf0", "#bcd9fb", "#7db7f7", "#3d8ef0", "#1E5FD0"];

async function loadData() {
  const inputFile = process.argv[2];
  if (inputFile && fs.existsSync(inputFile)) {
    return JSON.parse(fs.readFileSync(inputFile, "utf8"));
  }
  const res = await fetch(`https://github-contributions-api.jogruber.de/v4/${USERNAME}?y=last`, {
    headers: { "User-Agent": "profile-readme" },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch contributions: ${res.status} ${res.statusText}`);
  }
  return await res.json();
}

function formatShortDate(iso) {
  const [, mm, dd] = iso.split("-").map(Number);
  return `${MONTH_NAMES[mm - 1]} ${dd}`;
}

function buildSvg(data) {
  const days = data.contributions;
  const total = data.total.lastYear;

  const first = new Date(`${days[0].date}T00:00:00Z`);
  const pad = first.getUTCDay(); // 0=Sun..6=Sat
  const cells = [...Array(pad).fill(null), ...days];
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }

  let streak = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i].count > 0) streak++;
    else if (i !== days.length - 1) break;
  }
  const today = days[days.length - 1].count;
  let bestDay = days[0];
  for (const d of days) {
    if (d.count >= bestDay.count) bestDay = d;
  }

  const CELL = 13;
  const GAP = 3.4;
  const W = 960;
  const H = 306;
  const WX = 24;
  const WY = 14;
  const WW = 912;
  const WH = 278;

  const gx = WX + (WW - weeks.length * (CELL + GAP) + GAP) / 2;
  const gy = WY + 40 + 84;

  const parts = [];
  const monLabels = [];
  let lastM = null;
  let lastX = -999;

  for (let wi = 0; wi < weeks.length; wi++) {
    const wk = weeks[wi];
    const x = gx + wi * (CELL + GAP);
    for (let di = 0; di < wk.length; di++) {
      const d = wk[di];
      if (!d) continue;
      const y = gy + di * (CELL + GAP);
      const delay = (wi * 0.045 + di * 0.012).toFixed(2);
      const fill = LEVEL_COLORS[Math.min(Math.max(d.level, 0), 4)];
      parts.push(
        `<rect class="c" style="animation-delay:${delay}s" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${CELL}" height="${CELL}" rx="3" fill="${fill}"><title>${d.date}: ${d.count} contributions</title></rect>`
      );
    }
    const firstValid = wk.find(Boolean);
    if (firstValid) {
      const mIdx = Number(firstValid.date.split("-")[1]) - 1;
      const m = MONTH_NAMES[mIdx];
      if (m !== lastM && wi < weeks.length - 2 && x - lastX >= 44) {
        lastX = x;
        monLabels.push(
          `<text x="${x.toFixed(1)}" y="${gy - 8}" font-family="${SANS}" font-size="10.5" fill="#9ca3af">${m}</text>`
        );
        lastM = m;
      }
    }
  }

  for (const [di, lab] of [[1, "Mon"], [3, "Wed"], [5, "Fri"]]) {
    monLabels.push(
      `<text x="${(gx - 8).toFixed(1)}" y="${(gy + di * (CELL + GAP) + 10.5).toFixed(1)}" text-anchor="end" font-family="${SANS}" font-size="10" fill="#9ca3af">${lab}</text>`
    );
  }

  const stat = (x, big, small, anchor = "start") =>
    `<text x="${x}" y="${WY + 40 + 34}" text-anchor="${anchor}" font-family="${SANS}" font-size="22" font-weight="800" letter-spacing="-.5" fill="#0a0a0a">${big}</text>` +
    `<text x="${x}" y="${WY + 40 + 52}" text-anchor="${anchor}" font-family="${SANS}" font-size="11.5" fill="#6b7280">${small}</text>`;

  const legendX = WX + WW - 30;
  const legend = LEVEL_COLORS.map(
    (c, i) =>
      `<rect x="${legendX - 18 * (5 - i) - 34}" y="${WY + WH - 27}" width="11" height="11" rx="2.5" fill="${c}"/>`
  ).join("");

  const midBig = streak >= 3 ? `<tspan class="fire">&#x1F525;</tspan> ${streak}-day streak` : `${today} today`;
  const midSmall = streak >= 3 ? `${today} today` : "keeping it going";
  const rightX = (gx + weeks.length * (CELL + GAP) - GAP).toFixed(1);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${total} GitHub contributions in the last year, a ${streak}-day streak">
<defs><filter id="sh" x="-5%" y="-5%" width="110%" height="125%"><feDropShadow dy="8" stdDeviation="10" flood-color="#0a2a6e" flood-opacity=".16"/></filter>
<clipPath id="cl"><rect x="${WX}" y="${WY}" width="${WW}" height="${WH}" rx="14"/></clipPath></defs>
<style>
.c{transform-box:fill-box;transform-origin:center;opacity:0;animation:pop 14s ease-out infinite backwards}
@keyframes pop{0%{opacity:0;transform:scale(.2)}4%{opacity:1;transform:scale(1.18)}6%{transform:scale(1)}90%{opacity:1;transform:scale(1)}96%,100%{opacity:0;transform:scale(.6)}}
.fire{animation:fire 1.6s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:bottom center}
@keyframes fire{from{transform:scale(1) rotate(-4deg)}to{transform:scale(1.14) rotate(4deg)}}
@media (prefers-reduced-motion: reduce){*{animation:none!important}.c{opacity:1}}
</style>
<g filter="url(#sh)"><rect x="${WX}" y="${WY}" width="${WW}" height="${WH}" rx="14" fill="#fff"/></g>
<g clip-path="url(#cl)"><rect x="${WX}" y="${WY}" width="${WW}" height="40" fill="#f6f6f8"/><rect x="${WX}" y="${WY + 39}" width="${WW}" height="1" fill="#000" fill-opacity=".07"/></g>
<circle cx="${WX + 22}" cy="${WY + 20}" r="6.5" fill="#ff5f57" stroke="#000" stroke-opacity=".1"/><circle cx="${WX + 42}" cy="${WY + 20}" r="6.5" fill="#febc2e" stroke="#000" stroke-opacity=".1"/><circle cx="${WX + 62}" cy="${WY + 20}" r="6.5" fill="#28c840" stroke="#000" stroke-opacity=".1"/>
<text x="${W / 2}" y="${WY + 25}" text-anchor="middle" font-family="${SANS}" font-size="13.5" font-weight="600" fill="#262626">git log — ${USERNAME}</text>
${stat(gx.toFixed(1), total.toLocaleString("en-US"), "contributions in the last year")}
${stat(W / 2, midBig, midSmall, "middle")}
${stat(rightX, `${bestDay.count}`, `best day, ${formatShortDate(bestDay.date)}`, "end")}
${monLabels.join("")}
${parts.join("")}
<text x="${legendX - 18 * 5 - 40}" y="${WY + WH - 18}" text-anchor="end" font-family="${SANS}" font-size="10.5" fill="#9ca3af">less</text>${legend}<text x="${legendX}" y="${WY + WH - 18}" font-family="${SANS}" font-size="10.5" fill="#9ca3af">more</text>
</svg>
`;
}

async function main() {
  const data = await loadData();
  const svg = buildSvg(data);
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, svg, "utf8");
  console.log(`Updated ${OUT_PATH}: total=${data.total.lastYear}, days=${data.contributions.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
