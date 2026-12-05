import fs from "node:fs";
import path from "node:path";

const USERNAME = process.env.GH_USERNAME || "nandithshetty";
const OUT_PATH = path.resolve("assets/activity.svg");

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const LEVEL_COLORS = [
  "#F1F5F9", // 0
  "#DBEAFE", // 1
  "#93C5FD", // 2
  "#3B82F6", // 3
  "#1D4ED8", // 4
];

async function loadContributionsHtml() {
  const inputFile = process.argv[2];
  if (inputFile && fs.existsSync(inputFile)) {
    return fs.readFileSync(inputFile, "utf8");
  }
  const res = await fetch(`https://github.com/users/${USERNAME}/contributions`, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; GitHub-Profile-Activity-Generator)",
    },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch contributions: ${res.status} ${res.statusText}`);
  }
  return await res.text();
}

function parseContributions(html) {
  const totalMatch = html.match(/(\d[\d,]*)\s+contributions\s+in\s+the\s+last\s+year/);
  const totalText = totalMatch ? totalMatch[1] : "0";

  // Map tooltip id -> count
  const countsById = new Map();
  const tipRegex = /for="(contribution-day-component-[^"]+)"[^>]*>([^<]+)</g;
  for (const m of html.matchAll(tipRegex)) {
    const id = m[1];
    const msg = m[2].trim();
    const numMatch = msg.match(/^(\d+)\s+contribution/);
    countsById.set(id, numMatch ? Number(numMatch[1]) : 0);
  }

  // Extract all day cells: id gives row (day of week 0..6) and col (week 0..52)
  const cells = [];
  const cellRegex = /data-date="(\d{4}-\d{2}-\d{2})"[^>]*id="(contribution-day-component-(\d+)-(\d+))"[^>]*data-level="(\d)"/g;
  for (const m of html.matchAll(cellRegex)) {
    const date = m[1];
    const id = m[2];
    const row = Number(m[3]);
    const col = Number(m[4]);
    const level = Number(m[5]);
    const count = countsById.get(id) ?? 0;
    cells.push({ date, row, col, level, count });
  }

  if (cells.length === 0) {
    throw new Error("Could not parse contribution cells from GitHub HTML.");
  }

  // Sort chronologically to find latest day and best day
  const byDate = [...cells].sort((a, b) => a.date.localeCompare(b.date));
  const latest = byDate[byDate.length - 1];
  let best = byDate[0];
  for (const c of byDate) {
    if (c.count >= best.count) {
      best = c;
    }
  }

  const formatShortDate = (iso) => {
    const [, mm, dd] = iso.split("-").map(Number);
    return `${MONTH_NAMES[mm - 1]} ${dd}`;
  };

  return {
    totalText,
    todayCount: latest.count,
    bestCount: best.count,
    bestDateLabel: best.count > 0 ? `best day, ${formatShortDate(best.date)}` : "best day",
    cells,
  };
}

function buildActivitySvg(data) {
  const width = 840;
  const height = 248;
  const padX = 28;

  const maxCol = Math.max(...data.cells.map((c) => c.col));
  const cols = maxCol + 1;
  const gridWidth = width - padX * 2;
  const cellStep = gridWidth / cols;
  const cellSize = Math.floor(cellStep - 2.6);
  const gridStartX = Math.round((width - cols * cellStep) / 2);
  const gridStartY = 114;

  // Determine month label positions from row 0 (Sunday) dates
  const row0 = data.cells
    .filter((c) => c.row === 0)
    .sort((a, b) => a.col - b.col);

  const monthLabels = [];
  let prevMonth = -1;
  for (const c of row0) {
    const monthIdx = Number(c.date.split("-")[1]) - 1;
    if (monthIdx !== prevMonth) {
      // Avoid cramming a label at the very last column
      if (c.col <= maxCol - 1) {
        monthLabels.push({
          label: MONTH_NAMES[monthIdx],
          x: gridStartX + c.col * cellStep,
        });
      }
      prevMonth = monthIdx;
    }
  }

  const rectsSvg = data.cells
    .map((c) => {
      const x = (gridStartX + c.col * cellStep).toFixed(1);
      const y = (gridStartY + c.row * cellStep).toFixed(1);
      const fill = LEVEL_COLORS[Math.min(Math.max(c.level, 0), 4)];
      return `  <rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="2.5" fill="${fill}"><title>${c.date}: ${c.count} contributions</title></rect>`;
    })
    .join("\n");

  const monthsSvg = monthLabels
    .map(
      (m) =>
        `  <text x="${m.x.toFixed(1)}" y="104" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="10.5" fill="#64748B">${m.label}</text>`
    )
    .join("\n");

  const legendStartX = width - padX - 118;
  const legendSwatches = LEVEL_COLORS.map(
    (color, i) =>
      `  <rect x="${legendStartX + 34 + i * 14}" y="220" width="10" height="10" rx="2" fill="${color}" />`
  ).join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="GitHub contribution activity for ${USERNAME}">
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="#FFFFFF" stroke="#E2E8F0" />
  <!-- Window Header -->
  <path d="M 1 12.5 A 11.5 11.5 0 0 1 12.5 1 L ${width - 12.5} 1 A 11.5 11.5 0 0 1 ${width - 1} 12.5 L ${width - 1} 34 L 1 34 Z" fill="#F8FAFC" />
  <line x1="1" y1="34" x2="${width - 1}" y2="34" stroke="#E2E8F0" stroke-width="1" />
  <circle cx="20" cy="17.5" r="5" fill="#FF5F56" />
  <circle cx="36" cy="17.5" r="5" fill="#FFBD2E" />
  <circle cx="52" cy="17.5" r="5" fill="#27C93F" />
  <text x="${width / 2}" y="21.5" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="12" fill="#64748B">git log — ${USERNAME}</text>

  <!-- Summary Metrics -->
  <text x="${padX}" y="66" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="22" font-weight="700" fill="#0F172A">${data.totalText}</text>
  <text x="${padX}" y="82" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="11.5" fill="#64748B">contributions in the last year</text>

  <text x="${width / 2}" y="66" text-anchor="middle" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="22" font-weight="700" fill="#0F172A">${data.todayCount} today</text>
  <text x="${width / 2}" y="82" text-anchor="middle" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="11.5" fill="#64748B">${data.todayCount > 0 ? "active today" : "keeping it going"}</text>

  <text x="${width - padX}" y="66" text-anchor="end" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="22" font-weight="700" fill="#0F172A">${data.bestCount}</text>
  <text x="${width - padX}" y="82" text-anchor="end" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="11.5" fill="#64748B">${data.bestDateLabel}</text>

  <!-- Month Labels -->
${monthsSvg}

  <!-- Contribution Cells -->
${rectsSvg}

  <!-- Legend -->
  <text x="${legendStartX}" y="229" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="10.5" fill="#64748B">Less</text>
${legendSwatches}
  <text x="${legendStartX + 108}" y="229" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="10.5" fill="#64748B">More</text>
</svg>
`;
}

async function main() {
  const html = await loadContributionsHtml();
  const data = parseContributions(html);
  const svg = buildActivitySvg(data);
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, svg, "utf8");
  console.log(`Generated ${OUT_PATH}: total=${data.totalText}, today=${data.todayCount}, best=${data.bestCount} (${data.bestDateLabel})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
