/* eslint-disable no-console */
import fs from 'node:fs';
import path from 'node:path';

/**
 * CLI arguments:
 * --input <dir>           Directory containing *.ndjson shard metric files (default: all-perf-metrics)
 * --output-dir <dir>      Directory where perf-report.html and perf-summary.json are written (default: playwright-report)
 * --bucket-minutes <n>    Time-series bucket width in minutes (default: 1 if span <= 15m else 2)
 * --env-name <name>       Environment label (default: process.env.TEST_ENV ?? 'UNKNOWN')
 * --max-parallel <val>    Concurrency label (default: process.env.MAX_PARALLEL ?? 'default')
 */
function parseArgs(argv) {
  const args = {
    input: 'all-perf-metrics',
    outputDir: 'playwright-report',
    bucketMinutes: null,
    envName: process.env.TEST_ENV ?? 'UNKNOWN',
    maxParallel: process.env.MAX_PARALLEL || 'default',
  };

  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const next = argv[i + 1];
    if (flag === '--input' && next) {
      args.input = next;
      i++;
    } else if (flag === '--output-dir' && next) {
      args.outputDir = next;
      i++;
    } else if (flag === '--bucket-minutes' && next) {
      const parsed = Number(next);
      if (Number.isFinite(parsed) && parsed > 0) {
        args.bucketMinutes = parsed;
      }
      i++;
    } else if (flag === '--env-name' && next) {
      args.envName = next;
      i++;
    } else if (flag === '--max-parallel' && next) {
      args.maxParallel = next;
      i++;
    }
  }

  return args;
}

function collectNdjsonFiles(dir) {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectNdjsonFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.ndjson')) {
      results.push(fullPath);
    }
  }
  return results;
}

function percentile(sorted, p) {
  if (sorted.length === 0) {
    return null;
  }
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index];
}

function summarizeNumbers(values) {
  const valid = values.filter(v => typeof v === 'number' && Number.isFinite(v) && v >= 0).sort((a, b) => a - b);
  if (valid.length === 0) {
    return { avg: null, p50: null, p90: null, p95: null, p99: null, max: null };
  }
  const sum = valid.reduce((acc, v) => acc + v, 0);
  return {
    avg: Math.round(sum / valid.length),
    p50: percentile(valid, 50),
    p90: percentile(valid, 90),
    p95: percentile(valid, 95),
    p99: percentile(valid, 99),
    max: valid[valid.length - 1],
  };
}

function isAbortedRecord(record) {
  return record.status === 0 && record.failureText === 'net::ERR_ABORTED';
}

function isErrorRecord(record) {
  return !isAbortedRecord(record) && (record.status === 0 || record.status >= 500);
}

function formatMs(val) {
  return val === null || val === undefined ? '-' : `${val} ms`;
}

function formatDrift(driftPct) {
  if (driftPct === null || driftPct === undefined) {
    return '-';
  }
  return driftPct > 0 ? `+${driftPct}%` : `${driftPct}%`;
}

function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildLatencySvg(buckets) {
  const width = 920;
  const height = 280;
  const pad = { top: 24, right: 56, bottom: 44, left: 72 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxY = Math.max(100, ...buckets.flatMap(b => [b.ttfbP50 ?? 0, b.ttfbP90 ?? 0, b.ttfbP95 ?? 0]));

  const xFor = i => (buckets.length <= 1 ? pad.left + plotW / 2 : pad.left + (i / (buckets.length - 1)) * plotW);
  const yFor = val => pad.top + plotH - (Math.min(maxY, Math.max(0, val)) / maxY) * plotH;

  const buildPolyline = (key, color) => {
    const pts = buckets
      .map((b, i) =>
        b[key] !== null && b[key] !== undefined ? `${xFor(i).toFixed(1)},${yFor(b[key]).toFixed(1)}` : null
      )
      .filter(Boolean);
    if (pts.length === 0) {
      return '';
    }
    if (pts.length === 1) {
      const [cx, cy] = pts[0].split(',');
      return `<circle cx="${cx}" cy="${cy}" r="4" fill="${color}" />`;
    }
    return `<polyline fill="none" stroke="${color}" stroke-width="2.2" points="${pts.join(' ')}" />`;
  };

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(frac => {
    const val = Math.round(maxY * frac);
    const y = yFor(val);
    return `
      <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="#21262d" stroke-dasharray="3,3" />
      <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#8b949e">${val} ms</text>
    `;
  });

  const labelStep = Math.max(1, Math.ceil(buckets.length / 8));
  const xLabels = buckets
    .filter((_, i) => i % labelStep === 0 || i === buckets.length - 1)
    .map(b => {
      const idx = buckets.indexOf(b);
      const x = xFor(idx);
      return `<text x="${x}" y="${height - 14}" text-anchor="middle" font-size="11" fill="#8b949e">${b.elapsedMin}m (${b.startIso.slice(11, 16)}Z)</text>`;
    });

  return `
    <svg viewBox="0 0 ${width} ${height}" class="chart-svg" role="img" aria-label="Server TTFB Over Time">
      ${yTicks.join('')}
      <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${pad.top + plotH}" stroke="#30363d" />
      <line x1="${pad.left}" y1="${pad.top + plotH}" x2="${width - pad.right}" y2="${pad.top + plotH}" stroke="#30363d" />
      ${buildPolyline('ttfbP95', '#f85149')}
      ${buildPolyline('ttfbP90', '#f0883e')}
      ${buildPolyline('ttfbP50', '#58a6ff')}
      ${xLabels.join('')}
    </svg>
  `;
}

function buildThroughputSvg(buckets) {
  const width = 920;
  const height = 260;
  const pad = { top: 24, right: 68, bottom: 44, left: 76 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxReq = Math.max(1, ...buckets.map(b => b.reqPerMin));
  const maxShards = Math.max(1, ...buckets.map(b => b.activeShards));
  const barW = Math.max(4, Math.min(36, (plotW / Math.max(1, buckets.length)) * 0.65));

  const xFor = i => (buckets.length <= 1 ? pad.left + plotW / 2 : pad.left + (i / (buckets.length - 1)) * plotW);
  const yReq = val => pad.top + plotH - (val / maxReq) * plotH;
  const yShard = val => pad.top + plotH - (val / maxShards) * plotH;

  const bars = buckets.map((b, i) => {
    const x = xFor(i) - barW / 2;
    const y = yReq(b.reqPerMin);
    const h = pad.top + plotH - y;
    const title = `${b.elapsedMin}m: ${b.reqPerMin} req/min, ${b.activeShards} active shards, ${b.errors} errors`;
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" fill="#1f6feb" fill-opacity="0.7"><title>${escapeHtml(title)}</title></rect>`;
  });

  const shardPts = buckets.map((b, i) => `${xFor(i).toFixed(1)},${yShard(b.activeShards).toFixed(1)}`);
  const shardLine =
    shardPts.length === 1
      ? `<circle cx="${shardPts[0].split(',')[0]}" cy="${shardPts[0].split(',')[1]}" r="4" fill="#2dd4bf" />`
      : `<polyline fill="none" stroke="#2dd4bf" stroke-width="2.2" points="${shardPts.join(' ')}" />`;

  const errorMarkers = buckets
    .map((b, i) =>
      b.errors > 0
        ? `<circle cx="${xFor(i).toFixed(1)}" cy="${(pad.top + 8).toFixed(1)}" r="5" fill="#f85149"><title>${b.errors} errors</title></circle>`
        : ''
    )
    .join('');

  const yTicks = [0, 0.5, 1].map(frac => {
    const reqVal = Math.round(maxReq * frac);
    const shardVal = Math.round(maxShards * frac);
    const y = yReq(reqVal);
    return `
      <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="#21262d" stroke-dasharray="3,3" />
      <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#58a6ff">${reqVal} req/m</text>
      <text x="${width - pad.right + 8}" y="${y + 4}" text-anchor="start" font-size="11" fill="#2dd4bf">${shardVal} shards</text>
    `;
  });

  const labelStep = Math.max(1, Math.ceil(buckets.length / 8));
  const xLabels = buckets
    .filter((_, i) => i % labelStep === 0 || i === buckets.length - 1)
    .map(b => {
      const idx = buckets.indexOf(b);
      return `<text x="${xFor(idx)}" y="${height - 14}" text-anchor="middle" font-size="11" fill="#8b949e">${b.elapsedMin}m</text>`;
    });

  return `
    <svg viewBox="0 0 ${width} ${height}" class="chart-svg" role="img" aria-label="Concurrency and Throughput Over Time">
      ${yTicks.join('')}
      <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${pad.top + plotH}" stroke="#30363d" />
      <line x1="${pad.left}" y1="${pad.top + plotH}" x2="${width - pad.right}" y2="${pad.top + plotH}" stroke="#30363d" />
      ${bars.join('')}
      ${shardLine}
      ${errorMarkers}
      ${xLabels.join('')}
    </svg>
  `;
}

function renderHtmlReport({
  metadata,
  summary,
  buckets,
  endpoints,
  slowestRequests,
  errorBreakdown,
  errorOccurrences,
}) {
  const bucketRows = buckets
    .map(
      b => `
      <tr>
        <td>${b.elapsedMin}m (${escapeHtml(b.startIso.slice(11, 19))}Z)</td>
        <td>${b.count}</td>
        <td>${b.reqPerMin}</td>
        <td>${b.activeShards}</td>
        <td class="${b.errors > 0 ? 'err-cell' : ''}">${b.errors}</td>
        <td>${formatMs(b.ttfbP50)}</td>
        <td>${formatMs(b.ttfbP90)}</td>
        <td>${formatMs(b.ttfbP95)}</td>
        <td>${formatMs(b.ttfbMax)}</td>
        <td>${formatMs(b.totalP95)}</td>
      </tr>`
    )
    .join('');

  const endpointRows = endpoints
    .slice(0, 30)
    .map(
      e => `
      <tr>
        <td class="mono">${escapeHtml(e.endpoint)}</td>
        <td>${e.count}</td>
        <td class="${e.errors > 0 ? 'err-cell' : ''}">${e.errors}</td>
        <td>${formatMs(e.ttfbP50)}</td>
        <td>${formatMs(e.ttfbP95)}</td>
        <td>${formatMs(e.ttfbMax)}</td>
        <td>${formatMs(e.earlyTtfbP50)}</td>
        <td>${formatMs(e.lateTtfbP50)}</td>
        <td class="${e.driftPct !== null && e.driftPct >= 50 ? 'warn-cell' : ''}">${formatDrift(e.driftPct)}</td>
      </tr>`
    )
    .join('');

  const slowRows = slowestRequests
    .map(
      r => `
      <tr>
        <td>${escapeHtml(r.tsIso.slice(11, 23))}Z</td>
        <td class="mono">${escapeHtml(r.method)} ${escapeHtml(r.route)}</td>
        <td class="${r.status === 0 || r.status >= 500 ? 'err-cell' : ''}">${r.status}</td>
        <td>${formatMs(r.ttfbMs)}</td>
        <td>${formatMs(r.totalMs)}</td>
        <td>${escapeHtml(r.project)} (${escapeHtml(r.shard)})</td>
        <td>${escapeHtml(r.testTitle)}${r.failureText ? ` - <span class="err-cell">${escapeHtml(r.failureText)}</span>` : ''}</td>
      </tr>`
    )
    .join('');

  const errorBreakdownRows = errorBreakdown.length
    ? errorBreakdown
        .map(
          e => `
      <tr>
        <td class="mono ${e.category === '5xx' ? 'err-cell' : e.category === 'network' ? 'warn-cell' : ''}">${escapeHtml(e.errorType)}</td>
        <td>${escapeHtml(e.category)}</td>
        <td>${e.count}</td>
        <td>${e.pctOfErrors}%</td>
        <td>${e.firstElapsedMin}m</td>
        <td>${e.lastElapsedMin}m</td>
      </tr>`
        )
        .join('')
    : `<tr><td colspan="6" class="empty-cell">No error requests recorded in this run.</td></tr>`;

  const errorOccurrenceRows = errorOccurrences.length
    ? errorOccurrences
        .map(
          r => `
      <tr data-err-cat="${escapeHtml(r.category)}">
        <td>${escapeHtml(r.tsIso.slice(11, 23))}Z (${r.elapsedMin}m)</td>
        <td class="mono ${r.category === '5xx' ? 'err-cell' : r.category === 'network' ? 'warn-cell' : ''}">${r.status > 0 ? `HTTP ${r.status}` : escapeHtml(r.failureText || 'Network Error')}</td>
        <td class="mono">${escapeHtml(r.method)} ${escapeHtml(r.route)}</td>
        <td>${formatMs(r.ttfbMs)}</td>
        <td>${escapeHtml(r.project)} (${escapeHtml(r.shard)})</td>
        <td>${escapeHtml(r.testTitle)}${r.status > 0 && r.failureText ? ` - <span class="err-cell">${escapeHtml(r.failureText)}</span>` : ''}</td>
      </tr>`
        )
        .join('')
    : `<tr><td colspan="6" class="empty-cell">No error occurrences recorded in this run.</td></tr>`;

  const errCounts = {
    all: errorOccurrences.length,
    '5xx': errorOccurrences.filter(e => e.category === '5xx').length,
    '4xx': errorOccurrences.filter(e => e.category === '4xx').length,
    network: errorOccurrences.filter(e => e.category === 'network').length,
  };

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="color-scheme" content="dark" />
  <title>Web Server Performance Report - ${escapeHtml(metadata.envName)}</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; margin: 24px; color: #e6edf3; background: #0d1117; }
    h1, h2 { margin: 0 0 12px; color: #f0f6fc; }
    .meta { color: #8b949e; margin-bottom: 20px; font-size: 14px; }
    .meta strong { color: #e6edf3; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); gap: 12px; margin-bottom: 20px; }
    .card { background: #161b22; border: 1px solid #30363d; border-radius: 8px; padding: 14px; }
    .card-label { font-size: 12px; color: #8b949e; text-transform: uppercase; letter-spacing: 0.04em; }
    .card-val { font-size: 22px; font-weight: 700; margin-top: 4px; color: #f0f6fc; }
    .card-hint { font-size: 11px; color: #8b949e; margin-top: 6px; line-height: 1.4; }
    .filter-bar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
    .filter-btn { background: #21262d; color: #c9d1d9; border: 1px solid #30363d; border-radius: 6px; padding: 5px 10px; font-size: 12px; cursor: pointer; }
    .filter-btn.active { background: #1f6feb; color: #ffffff; border-color: #388bfd; }
    .empty-cell { color: #8b949e; text-align: center; padding: 14px; }
    .guide { background: #161b22; border: 1px solid #30363d; border-left: 3px solid #58a6ff; border-radius: 8px; padding: 14px 16px; margin-bottom: 20px; font-size: 13px; color: #c9d1d9; line-height: 1.55; }
    .guide summary { font-weight: 600; color: #f0f6fc; cursor: pointer; font-size: 14px; }
    .guide ul { margin: 10px 0 0; padding-left: 20px; }
    .guide li { margin-bottom: 6px; }
    .guide code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; background: #21262d; padding: 1px 5px; border-radius: 4px; color: #e6edf3; }
    .panel { background: #161b22; border: 1px solid #30363d; border-radius: 8px; padding: 16px; margin-bottom: 20px; }
    .section-note { font-size: 13px; color: #8b949e; margin: -4px 0 12px; line-height: 1.5; }
    .legend { display: flex; gap: 16px; font-size: 13px; margin-bottom: 8px; flex-wrap: wrap; color: #c9d1d9; }
    .dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 6px; }
    .chart-svg { width: 100%; height: auto; display: block; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border-bottom: 1px solid #21262d; padding: 8px 10px; text-align: left; }
    th { background: #21262d; color: #f0f6fc; font-weight: 600; position: sticky; top: 0; }
    tbody tr:hover { background: #1c2128; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
    .err-cell { color: #f85149; font-weight: 600; }
    .warn-cell { color: #d29922; font-weight: 600; }
  </style>
</head>
<body>
  <h1>Web Server Performance Report</h1>
  <div class="meta">
    Environment: <strong>${escapeHtml(metadata.envName)}</strong> |
    max-parallel: <strong>${escapeHtml(metadata.maxParallel)}</strong> |
    Window: <strong>${escapeHtml(summary.runStartIso)}</strong> to <strong>${escapeHtml(summary.runEndIso)}</strong> (${summary.durationMinutes} min) |
    Bucket width: <strong>${metadata.bucketMinutes} min</strong>
  </div>

  <div class="cards">
    <div class="card">
      <div class="card-label">Tracked Requests</div>
      <div class="card-val">${summary.totalRequests}</div>
      <div class="card-hint">Document, XHR &amp; fetch calls to target instance (excludes static assets)</div>
    </div>
    <div class="card">
      <div class="card-label">Server / Net Errors</div>
      <div class="card-val ${summary.errorRequests > 0 ? 'err-cell' : ''}">${summary.errorRequests} (${summary.errorRatePct}%)</div>
      <div class="card-hint">HTTP 5xx, Cloudflare 520/522/524, and transport failures (excludes ${summary.abortedRequests} client-aborted <code>net::ERR_ABORTED</code>)</div>
    </div>
    <div class="card">
      <div class="card-label">TTFB p50 / p95</div>
      <div class="card-val">${formatMs(summary.ttfb.p50)} / ${formatMs(summary.ttfb.p95)}</div>
      <div class="card-hint">Typical (median) vs. tail (95th percentile) server response time</div>
    </div>
    <div class="card">
      <div class="card-label">TTFB Max</div>
      <div class="card-val">${formatMs(summary.ttfb.max)}</div>
      <div class="card-hint">Single slowest server response; &ge;100s typically triggers Cloudflare 524</div>
    </div>
    <div class="card">
      <div class="card-label">Peak Active Shards</div>
      <div class="card-val">${summary.peakActiveShards}</div>
      <div class="card-hint">Max distinct project:shard workers active in any time bucket</div>
    </div>
    <div class="card">
      <div class="card-label">Peak Throughput</div>
      <div class="card-val">${summary.peakReqPerMin} req/min</div>
      <div class="card-hint">Highest request rate served per minute across all shards</div>
    </div>
  </div>

  <details class="guide" open>
    <summary>How to Read This Report</summary>
    <ul>
      <li><strong>TTFB vs Total</strong>: <code>TTFB</code> (<code>responseStart - requestStart</code>) isolates web server + database processing time before payload download; <code>Total</code> includes response transfer time.</li>
      <li><strong>Percentiles (<code>p50</code> / <code>p90</code> / <code>p95</code>)</strong>: <code>p50</code> is the typical (median) request, while <code>p95</code> shows the slowest 5% tail. When <code>p50</code> stays flat while <code>p95</code> spikes, the server is queueing or contending on specific heavy operations rather than suffering baseline network lag.</li>
      <li><strong>Concurrency Correlation</strong>: Compare <em>Server TTFB Over Time</em> against <em>Active Shards</em> and <em>Requests / min</em> directly below it. If <code>p95</code> drops sharply once active shards fall late in the run, concurrency saturation was the bottleneck; if throughput drops while active shards remain high, the server experienced a stall or lock wait.</li>
      <li><strong>Errors &amp; Status Codes</strong>: Status <code>0</code> indicates a browser-aborted or timed-out request; <code>520</code>/<code>522</code>/<code>524</code> indicate Cloudflare origin/100s timeout errors; <code>5xx</code> indicates application server errors.</li>
    </ul>
  </details>

  <div class="panel">
    <h2>Server TTFB Over Time</h2>
    <p class="section-note">Tracks median (<code>p50</code>) and tail (<code>p90</code>, <code>p95</code>) server response latency across equal elapsed-time buckets. Sustained divergence between <code>p50</code> and <code>p95</code> reveals server-side queueing on heavy requests.</p>
    <div class="legend">
      <span><span class="dot" style="background:#58a6ff"></span>p50 TTFB</span>
      <span><span class="dot" style="background:#f0883e"></span>p90 TTFB</span>
      <span><span class="dot" style="background:#f85149"></span>p95 TTFB</span>
    </div>
    ${buildLatencySvg(buckets)}
  </div>

  <div class="panel">
    <h2>Throughput, Active Shards & Errors Over Time</h2>
    <p class="section-note">Shows how request rate (bars) and active shard concurrency (teal line) relate to latency spikes and errors (red markers). A sudden throughput dip while shards remain flat usually indicates requests piling up on the server.</p>
    <div class="legend">
      <span><span class="dot" style="background:#1f6feb"></span>Requests / min</span>
      <span><span class="dot" style="background:#2dd4bf"></span>Active shards</span>
      <span><span class="dot" style="background:#f85149"></span>Bucket has 5xx / failed request</span>
    </div>
    ${buildThroughputSvg(buckets)}
  </div>

  <div class="panel">
    <h2>Time-Series Buckets</h2>
    <p class="section-note">Exact per-bucket counts, concurrency, error totals (HTTP <code>5xx</code> or status <code>0</code>), and percentiles across the run. Compare <code>Total p95</code> against <code>TTFB p95</code> to verify delays came from server processing rather than slow downloads.</p>
    <table>
      <thead>
        <tr>
          <th>Elapsed (UTC)</th><th>Reqs</th><th>Req/min</th><th>Active Shards</th><th>Errors</th>
          <th>TTFB p50</th><th>TTFB p90</th><th>TTFB p95</th><th>TTFB Max</th><th>Total p95</th>
        </tr>
      </thead>
      <tbody>${bucketRows}</tbody>
    </table>
  </div>

  <div class="panel">
    <h2>Slowest & Degrading Endpoints (Top 30 by TTFB p95)</h2>
    <p class="section-note">Routes normalized by replacing numeric IDs (<code>:id</code>) and GUIDs (<code>:guid</code>). <code>Early p50</code> covers the first third of the run and <code>Late p50</code> covers the final third. Positive <code>Drift</code> (<code>+X%</code>) indicates progressive slowdown; negative <code>Drift</code> (<code>-X%</code>) indicates recovery as late-run concurrency drops (requires &ge;3 samples in both thirds).</p>
    <table>
      <thead>
        <tr>
          <th>Endpoint</th><th>Count</th><th>Errors</th><th>TTFB p50</th><th>TTFB p95</th><th>TTFB Max</th>
          <th>Early p50</th><th>Late p50</th><th>Drift</th>
        </tr>
      </thead>
      <tbody>${endpointRows}</tbody>
    </table>
  </div>

  <div class="panel">
    <h2>Slowest Individual Requests (Top 25)</h2>
    <p class="section-note">The worst single requests by TTFB (falling back to Total duration for aborted requests without headers). Use <code>Time (UTC)</code>, <code>Shard</code>, and <code>Test</code> to match server stalls directly to failing Playwright traces.</p>
    <table>
      <thead>
        <tr>
          <th>Time (UTC)</th><th>Endpoint</th><th>Status</th><th>TTFB</th><th>Total</th><th>Shard</th><th>Test</th>
        </tr>
      </thead>
      <tbody>${slowRows}</tbody>
    </table>
  </div>

  <div class="panel">
    <h2>Error Breakdown by Status / Failure Type</h2>
    <p class="section-note">Groups all non-2xx/3xx and failed requests by HTTP status or network error text so you can separate benign browser cancellations (<code>net::ERR_ABORTED</code>) from real server failures (<code>HTTP 500</code>, <code>HTTP 502</code>, <code>HTTP 524</code>).</p>
    <table>
      <thead>
        <tr>
          <th>Error Type</th><th>Category</th><th>Count</th><th>% of Errors</th><th>First Seen</th><th>Last Seen</th>
        </tr>
      </thead>
      <tbody>${errorBreakdownRows}</tbody>
    </table>
  </div>

  <div class="panel">
    <h2>Error Occurrences${summary.errorRequests > errorOccurrences.length ? ` (Showing ${errorOccurrences.length} of ${summary.errorRequests}, 5xx prioritized)` : ` (${errorOccurrences.length})`}</h2>
    <p class="section-note">Individual error events with timestamp, elapsed minute, route, shard, and test title. Use the filter buttons below to isolate <code>5xx</code> server/gateway errors from <code>4xx</code> or aborted network requests.</p>
    <div class="filter-bar" role="group" aria-label="Filter error occurrences">
      <button type="button" class="filter-btn active" data-filter="all">All (${errCounts.all})</button>
      <button type="button" class="filter-btn" data-filter="5xx">5xx (${errCounts['5xx']})</button>
      <button type="button" class="filter-btn" data-filter="4xx">4xx (${errCounts['4xx']})</button>
      <button type="button" class="filter-btn" data-filter="network">Network / Failed (${errCounts.network})</button>
    </div>
    <table id="error-occurrences-table">
      <thead>
        <tr>
          <th>Time (UTC / Elapsed)</th><th>Error</th><th>Endpoint</th><th>TTFB</th><th>Shard</th><th>Test</th>
        </tr>
      </thead>
      <tbody>${errorOccurrenceRows}</tbody>
    </table>
  </div>

  <script>
    (function () {
      var buttons = document.querySelectorAll('.filter-btn');
      var rows = document.querySelectorAll('#error-occurrences-table tbody tr[data-err-cat]');
      buttons.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var cat = btn.getAttribute('data-filter');
          buttons.forEach(function (b) { b.classList.toggle('active', b === btn); });
          rows.forEach(function (row) {
            row.style.display = cat === 'all' || row.getAttribute('data-err-cat') === cat ? '' : 'none';
          });
        });
      });
    })();
  </script>
</body>
</html>
`;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const files = collectNdjsonFiles(args.input);
  if (files.length === 0) {
    console.log(`No .ndjson performance metric files found under "${args.input}"; skipping report generation.`);
    return;
  }

  const records = [];
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      if (!line.trim()) {
        continue;
      }
      try {
        const parsed = JSON.parse(line);
        if (typeof parsed.ts === 'number' && Number.isFinite(parsed.ts)) {
          records.push(parsed);
        }
      } catch {
        // Ignore partially flushed trailing line if a worker terminated abruptly.
      }
    }
  }

  if (records.length === 0) {
    console.log(`Found ${files.length} metric file(s) but 0 valid records; skipping report generation.`);
    return;
  }

  records.sort((a, b) => a.ts - b.ts);
  const minTs = records[0].ts;
  const maxTs = records[records.length - 1].ts;
  const spanMinutes = Math.max(0.01, (maxTs - minTs) / 60_000);
  const bucketMinutes = args.bucketMinutes ?? (spanMinutes <= 15 ? 1 : 2);
  const bucketMs = bucketMinutes * 60_000;
  const bucketCount = Math.max(1, Math.floor((maxTs - minTs) / bucketMs) + 1);

  const bucketGroups = Array.from({ length: bucketCount }, () => []);
  for (const rec of records) {
    const idx = Math.min(bucketCount - 1, Math.max(0, Math.floor((rec.ts - minTs) / bucketMs)));
    bucketGroups[idx].push(rec);
  }

  const buckets = bucketGroups.map((group, idx) => {
    const ttfbStats = summarizeNumbers(group.map(r => r.ttfbMs));
    const totalStats = summarizeNumbers(group.map(r => r.totalMs));
    const shards = new Set(group.map(r => `${r.project}:${r.shard}`));
    const errors = group.filter(isErrorRecord).length;
    return {
      elapsedMin: idx * bucketMinutes,
      startIso: new Date(minTs + idx * bucketMs).toISOString(),
      count: group.length,
      reqPerMin: Math.round((group.length / bucketMinutes) * 10) / 10,
      activeShards: shards.size,
      errors,
      ttfbP50: ttfbStats.p50,
      ttfbP90: ttfbStats.p90,
      ttfbP95: ttfbStats.p95,
      ttfbMax: ttfbStats.max,
      totalP50: totalStats.p50,
      totalP95: totalStats.p95,
    };
  });

  const earlyCutoff = minTs + (maxTs - minTs) / 3;
  const lateCutoff = minTs + ((maxTs - minTs) * 2) / 3;
  const endpointMap = new Map();

  for (const rec of records) {
    const key = `${rec.method} ${rec.route}`;
    let group = endpointMap.get(key);
    if (!group) {
      group = { endpoint: key, records: [] };
      endpointMap.set(key, group);
    }
    group.records.push(rec);
  }

  const endpoints = Array.from(endpointMap.values())
    .map(group => {
      const stats = summarizeNumbers(group.records.map(r => r.ttfbMs));
      const earlyStats = summarizeNumbers(group.records.filter(r => r.ts <= earlyCutoff).map(r => r.ttfbMs));
      const lateStats = summarizeNumbers(group.records.filter(r => r.ts >= lateCutoff).map(r => r.ttfbMs));
      const earlyCount = group.records.filter(r => r.ts <= earlyCutoff && typeof r.ttfbMs === 'number').length;
      const lateCount = group.records.filter(r => r.ts >= lateCutoff && typeof r.ttfbMs === 'number').length;

      let driftPct = null;
      if (earlyCount >= 3 && lateCount >= 3 && earlyStats.p50 && lateStats.p50 !== null) {
        driftPct = Math.round(((lateStats.p50 - earlyStats.p50) / earlyStats.p50) * 100);
      }

      return {
        endpoint: group.endpoint,
        count: group.records.length,
        errors: group.records.filter(isErrorRecord).length,
        ttfbP50: stats.p50,
        ttfbP95: stats.p95,
        ttfbMax: stats.max,
        earlyTtfbP50: earlyStats.p50,
        lateTtfbP50: lateStats.p50,
        driftPct,
      };
    })
    .sort((a, b) => (b.ttfbP95 ?? -1) - (a.ttfbP95 ?? -1));

  const slowestRequests = [...records]
    .sort((a, b) => (b.ttfbMs ?? b.totalMs ?? -1) - (a.ttfbMs ?? a.totalMs ?? -1))
    .slice(0, 25)
    .map(r => ({
      tsIso: new Date(r.ts).toISOString(),
      method: r.method,
      route: r.route,
      status: r.status,
      ttfbMs: r.ttfbMs,
      totalMs: r.totalMs,
      project: r.project,
      shard: r.shard,
      testTitle: r.testTitle,
      failureText: r.failureText ?? '',
    }));

  const abortedRequests = records.filter(isAbortedRecord).length;
  const errorRecords = records.filter(isErrorRecord);
  const errorRequests = errorRecords.length;

  function classifyErrorCategory(rec) {
    if (rec.status >= 500) {
      return '5xx';
    }
    if (rec.status >= 400) {
      return '4xx';
    }
    return 'network';
  }

  const errorBreakdownMap = new Map();
  for (const rec of errorRecords) {
    const category = classifyErrorCategory(rec);
    const errorType = rec.status > 0 ? `HTTP ${rec.status}` : rec.failureText || 'Network Error';
    const elapsedMin = Math.round(((rec.ts - minTs) / 60_000) * 10) / 10;
    let group = errorBreakdownMap.get(errorType);
    if (!group) {
      group = {
        errorType,
        category,
        count: 0,
        firstElapsedMin: elapsedMin,
        lastElapsedMin: elapsedMin,
      };
      errorBreakdownMap.set(errorType, group);
    }
    group.count += 1;
    if (elapsedMin < group.firstElapsedMin) {
      group.firstElapsedMin = elapsedMin;
    }
    if (elapsedMin > group.lastElapsedMin) {
      group.lastElapsedMin = elapsedMin;
    }
  }

  const errorBreakdown = Array.from(errorBreakdownMap.values())
    .map(g => ({
      ...g,
      pctOfErrors: errorRequests > 0 ? Math.round((g.count / errorRequests) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const categoryPriority = { '5xx': 0, '4xx': 1, network: 2 };
  const errorOccurrences = [...errorRecords]
    .sort((a, b) => {
      const pa = categoryPriority[classifyErrorCategory(a)];
      const pb = categoryPriority[classifyErrorCategory(b)];
      if (pa !== pb) {
        return pa - pb;
      }
      return a.ts - b.ts;
    })
    .slice(0, 500)
    .map(r => ({
      tsIso: new Date(r.ts).toISOString(),
      elapsedMin: Math.round(((r.ts - minTs) / 60_000) * 10) / 10,
      category: classifyErrorCategory(r),
      status: r.status,
      failureText: r.failureText ?? '',
      method: r.method,
      route: r.route,
      ttfbMs: r.ttfbMs,
      project: r.project,
      shard: r.shard,
      testTitle: r.testTitle,
    }));

  const summary = {
    totalRequests: records.length,
    errorRequests,
    errorRatePct: Math.round((errorRequests / records.length) * 1000) / 10,
    abortedRequests,
    runStartIso: new Date(minTs).toISOString(),
    runEndIso: new Date(maxTs).toISOString(),
    durationMinutes: Math.round(spanMinutes * 10) / 10,
    peakActiveShards: Math.max(0, ...buckets.map(b => b.activeShards)),
    peakReqPerMin: Math.max(0, ...buckets.map(b => b.reqPerMin)),
    ttfb: summarizeNumbers(records.map(r => r.ttfbMs)),
    total: summarizeNumbers(records.map(r => r.totalMs)),
  };

  const metadata = {
    envName: args.envName,
    maxParallel: args.maxParallel,
    bucketMinutes,
    metricFiles: files.length,
  };

  const reportData = {
    metadata,
    summary,
    buckets,
    endpoints: endpoints.slice(0, 50),
    slowestRequests,
    errorBreakdown,
    errorOccurrences,
  };

  fs.mkdirSync(args.outputDir, { recursive: true });
  fs.writeFileSync(path.join(args.outputDir, 'perf-summary.json'), JSON.stringify(reportData, null, 2));
  fs.writeFileSync(
    path.join(args.outputDir, 'perf-report.html'),
    renderHtmlReport({ metadata, summary, buckets, endpoints, slowestRequests, errorBreakdown, errorOccurrences })
  );

  console.log(
    `Generated performance report (${records.length} requests across ${files.length} files; TTFB p50=${summary.ttfb.p50}ms, p95=${summary.ttfb.p95}ms) -> ${args.outputDir}`
  );
}

main();
