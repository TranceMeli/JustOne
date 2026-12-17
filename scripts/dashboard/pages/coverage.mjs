// Page "Coverage": backend (Coverlet) and frontend (Vitest/v8) coverage by folder and by file.
import { backendCoverage, frontendCoverage } from '../data.mjs'
import { esc, page, percent } from '../layout.mjs'

const WEAK = 80 // below this a file counts as weakly covered

const color = (p) => (p === null ? '' : p < 50 ? 'red' : p < WEAK ? 'weak' : '')
// Bar and value sit at the left of the cell with a fixed value width, so the bars line up.
const cell = (p) => (p === null
  ? '<td class="pct muted" data-value="-1">n/a</td>'
  : `<td class="pct" data-value="${p}"><span class="mini" aria-hidden="true"><i class="${color(p)}" style="width:${p}%"></i></span><span class="pw">${percent(p, 1)}</span></td>`)

// Rate used for "weak": statements for the frontend, lines for the backend (C# has no statement figure).
const main = (f) => f.statements ?? f.lines

function byFolder(files) {
  const folders = new Map()
  for (const f of files) {
    const parts = f.file.split('/')
    const name = `${f.side} · ${parts.length > 2 ? `${parts[0]}/${parts[1]}` : parts[0]}`
    const o = folders.get(name) ?? { name, files: 0, covered: 0, count: 0 }
    o.files++
    o.count += f.count
    o.covered += f.count - f.open
    folders.set(name, o)
  }
  return [...folders.values()].map((o) => ({ ...o, pct: o.count ? (o.covered / o.count) * 100 : null })).sort((a, b) => a.name.localeCompare(b.name))
}

const SCRIPT = `
(() => {
  const tbody = document.querySelector('#files tbody'), count = document.getElementById('count');
  const rows = [...tbody.rows], original = rows.slice();
  const onlyWeak = document.getElementById('weak'), q = document.getElementById('q');
  function filter() {
    const text = q.value.trim().toLowerCase();
    let n = 0;
    for (const r of rows) {
      const show = (!text || r.dataset.text.includes(text)) && (!onlyWeak.checked || r.dataset.weak === '1');
      r.hidden = !show; if (show) n++;
    }
    count.textContent = 'Showing ' + n + ' of ' + rows.length + ' files';
  }
  q.addEventListener('input', filter); onlyWeak.addEventListener('change', filter);
  // Sort: click a column header (ascending, descending, third click = original order).
  for (const k of document.querySelectorAll('#files .sort')) {
    let direction = 0;
    k.addEventListener('click', () => {
      for (const x of document.querySelectorAll('#files .sort')) if (x !== k) x.setAttribute('aria-sort', 'none');
      direction = (direction + 1) % 3;
      const i = Number(k.dataset.col);
      const value = (r) => (i === 0 ? r.cells[0].textContent.toLowerCase() : Number(r.cells[i].dataset.value));
      const list = direction === 0 ? original : rows.slice().sort((a, b) => {
        const x = value(a), y = value(b);
        return (x < y ? -1 : x > y ? 1 : 0) * (direction === 1 ? 1 : -1);
      });
      tbody.append(...list);
      k.setAttribute('aria-sort', direction === 0 ? 'none' : direction === 1 ? 'ascending' : 'descending');
    });
  }
  filter();
})();
`

export function coveragePage() {
  if (!frontendCoverage && !backendCoverage) {
    return page({ title: 'Coverage', active: 'coverage', content: '<h2 class="page">Coverage</h2><section class="card"><p class="empty">No coverage data. Run <code>scripts/run-all-tests.ps1</code>.</p></section>' })
  }
  const kpi = (title, m, extra = '') => `<div class="kpi"><small>${title}</small><strong>${m.pct === null ? 'n/a' : percent(m.pct, 1)}</strong><span>${m.covered} of ${m.total}${extra}</span></div>`
  const f = frontendCoverage?.total, b = backendCoverage
  const kpis = [
    b && kpi('Backend lines', b.lines), b && kpi('Backend branches', b.branches),
    f && kpi('Frontend statements', f.statements), f && kpi('Frontend branches', f.branches),
  ].filter(Boolean).join('')

  const files = [...(backendCoverage?.files ?? []), ...(frontendCoverage?.files ?? [])]
    .sort((a, b) => (main(a) ?? 101) - (main(b) ?? 101) || a.file.localeCompare(b.file))
  const weak = files.filter((d) => (main(d) ?? 100) < WEAK).length

  const content = `
  <h2 class="page">Coverage</h2>
  <section class="kpis" aria-label="Totals">${kpis}</section>
  <section class="card" aria-labelledby="h-folder"><h2 id="h-folder">By folder</h2>
    <div class="table"><table>
      <thead><tr><th scope="col">Folder</th><th scope="col" class="num">Files</th><th scope="col">Covered (lines or statements)</th></tr></thead>
      <tbody>${byFolder(files).map((o) => `<tr><td>${esc(o.name)}</td><td class="num">${o.files}</td>${cell(o.pct)}</tr>`).join('')}</tbody>
    </table></div>
  </section>
  <section class="card" aria-labelledby="h-files"><h2 id="h-files">By file</h2>
    <div class="filter">
      <label class="sr-only" for="q">Search files</label><input id="q" type="search" placeholder="Search files" autocomplete="off">
      <label><input type="checkbox" id="weak"> Only files below ${WEAK} % (${weak})</label>
    </div>
    <p id="count" class="note" role="status" aria-live="polite">Showing ${files.length} of ${files.length} files</p>
    <div class="table"><table id="files">
      <thead><tr>
        <th scope="col"><button type="button" class="sort" data-col="0">File</button></th>
        <th scope="col"><button type="button" class="sort" data-col="1">Statements</button></th>
        <th scope="col"><button type="button" class="sort" data-col="2">Branches</button></th>
        <th scope="col"><button type="button" class="sort" data-col="3">Functions</button></th>
        <th scope="col"><button type="button" class="sort" data-col="4">Lines</button></th>
        <th scope="col" class="num"><button type="button" class="sort" data-col="5">Uncovered</button></th>
      </tr></thead>
      <tbody>${files.map((d) => `<tr data-text="${esc(d.file.toLowerCase())}" data-weak="${(main(d) ?? 100) < WEAK ? 1 : 0}">
        <td>${esc(d.file)}</td>${cell(d.statements)}${cell(d.branches)}${cell(d.functions)}${cell(d.lines)}<td class="num" data-value="${d.open}">${d.open} of ${d.count}</td></tr>`).join('')}</tbody>
    </table></div>
    <p class="note">Backend (C#, Coverlet) reports lines and branches only, frontend (Vitest) also statements and functions. Weak means below ${WEAK} % of statements, or of lines for the backend. Bars: from ${WEAK} % in the main colour, amber below, red below 50 %.</p>
  </section>`
  return page({ title: 'Coverage', active: 'coverage', content, script: SCRIPT })
}
