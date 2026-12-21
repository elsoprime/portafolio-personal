const fs = require('fs');
const path = require('path');

const root = process.cwd();
const mdPath = path.join(root, 'Plan', 'Plan-Orquestador.md');
const htmlPath = path.join(root, 'Plan', 'Plan-Orquestador.ejecutivo.html');
const pdfPath = path.join(root, 'Plan', 'Plan-Orquestador.ejecutivo.pdf');

const md = fs.readFileSync(mdPath, 'utf8');
const lines = md.split(/\r?\n/);

let title = 'Plan Orquestador Maestro';
const t = lines.find(l => l.startsWith('# '));
if (t) title = t.replace(/^#\s+/, '').trim();

const meta = {};
for (const l of lines) {
  const m = l.match(/^>\s*\*\*(.+?)\:\*\*\s*(.+)\s*$/);
  if (m) meta[m[1].trim()] = m[2].trim();
}

const sectionRegex = /^##\s+(.*)$/;
const sections = [];
for (let i = 0; i < lines.length; i++) {
  const m = lines[i].match(sectionRegex);
  if (m) sections.push({ id: `sec-${sections.length + 1}`, text: m[1].trim(), index: i });
}

function esc(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function markdownTableToHtml(block) {
  const rows = block
    .split(/\r?\n/)
    .map(r => r.trim())
    .filter(Boolean)
    .filter(r => r.startsWith('|'));
  if (rows.length < 2) return '';

  const header = rows[0].split('|').slice(1, -1).map(c => c.trim());
  const body = rows.slice(2).map(r => r.split('|').slice(1, -1).map(c => c.trim()));

  return `\n<table class="md-table">\n<thead><tr>${header.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>\n<tbody>\n${body.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('\n')}\n</tbody>\n</table>\n`;
}

function extractMetrics() {
  const out = [];
  for (const l of lines) {
    const m = l.match(/^-\s+([^:]+):\s*(.+)$/);
    if (m && /(Lighthouse|FCP|LCP|CLS|TTI)/i.test(m[1])) {
      out.push({ metric: m[1].trim(), target: m[2].trim() });
    }
  }
  return out;
}

function renderBody() {
  let html = '';
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    const h2 = line.match(/^##\s+(.*)$/);
    if (h2) {
      const sec = sections.find(s => s.text === h2[1].trim());
      html += `<h2 id="${sec ? sec.id : ''}">${esc(h2[1].trim())}</h2>\n`;
      i++;
      continue;
    }

    const h3 = line.match(/^###\s+(.*)$/);
    if (h3) {
      html += `<h3>${esc(h3[1].trim())}</h3>\n`;
      i++;
      continue;
    }

    if (/^\|/.test(line.trim())) {
      let j = i;
      const buff = [];
      while (j < lines.length && /^\|/.test(lines[j].trim())) {
        buff.push(lines[j]);
        j++;
      }
      html += markdownTableToHtml(buff.join('\n'));
      i = j;
      continue;
    }

    const bullet = line.match(/^-\s+(.*)$/);
    if (bullet) {
      const list = [];
      let j = i;
      while (j < lines.length) {
        const bm = lines[j].match(/^-\s+(.*)$/);
        if (!bm) break;
        list.push(bm[1]);
        j++;
      }
      html += `<ul>\n${list.map(x => `<li>${esc(x)}</li>`).join('\n')}\n</ul>\n`;
      i = j;
      continue;
    }

    const hr = line.trim() === '---';
    if (hr) {
      html += '<hr />\n';
      i++;
      continue;
    }

    if (line.trim().length > 0 && !line.startsWith('#') && !line.startsWith('>')) {
      html += `<p>${esc(line.trim())}</p>\n`;
    }

    i++;
  }
  return html;
}

const metrics = extractMetrics();
const toc = sections
  .map(s => `<li><a href="#${s.id}">${esc(s.text)}</a></li>`)
  .join('\n');

const now = new Date().toISOString().slice(0, 10);

const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${esc(title)} - Ejecutivo</title>
<style>
  @page { size: A4; margin: 18mm 16mm; }
  body { font-family: "Segoe UI", Arial, sans-serif; color: #1f2937; line-height: 1.45; }
  h1,h2,h3 { color: #0f172a; margin: 0.8rem 0 0.4rem; }
  h1 { font-size: 28px; }
  h2 { font-size: 20px; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px; margin-top: 1.2rem; }
  h3 { font-size: 16px; }
  p { margin: 0.35rem 0; }
  ul { margin: 0.3rem 0 0.55rem 1.2rem; }
  li { margin: 0.15rem 0; }
  hr { border: 0; border-top: 1px solid #e5e7eb; margin: 0.9rem 0; }
  .cover { min-height: 90vh; display: flex; flex-direction: column; justify-content: center; page-break-after: always; }
  .meta { background: #f8fafc; border: 1px solid #e2e8f0; padding: 14px; border-radius: 10px; margin-top: 18px; }
  .meta p { margin: 4px 0; }
  .small { color: #64748b; font-size: 12px; }
  .toc { page-break-after: always; }
  .toc ul { columns: 1; }
  .toc a { color: #0f172a; text-decoration: none; }
  .kpi { margin: 10px 0 18px; }
  table { width: 100%; border-collapse: collapse; margin: 8px 0 14px; font-size: 13px; }
  th, td { border: 1px solid #dbeafe; padding: 7px 8px; text-align: left; }
  th { background: #eff6ff; }
  .badge { display:inline-block; background:#dcfce7; color:#166534; border:1px solid #86efac; border-radius:999px; padding:2px 10px; font-size:12px; }
</style>
</head>
<body>
  <section class="cover">
    <h1>${esc(title)}</h1>
    <p class="small">Documento ejecutivo para planificación y arranque operativo del proyecto.</p>
    <div class="meta">
      <p><strong>Versión:</strong> ${esc(meta['Versión'] || meta['Version'] || '-')}</p>
      <p><strong>Fecha:</strong> ${esc(meta['Fecha'] || now)}</p>
      <p><strong>Estado:</strong> ${esc(meta['Estado'] || 'Aprobado para ejecución')}</p>
      <p><strong>Modelo orquestador:</strong> ${esc(meta['Modelo orquestador'] || '-')}</p>
      <p><strong>Repositorio Frontend:</strong> ${esc(meta['Repositorio Frontend'] || '-')}</p>
      <p><strong>Repositorio Backend:</strong> ${esc(meta['Repositorio Backend'] || '-')}</p>
      <p><strong>Deploy target:</strong> ${esc(meta['Deploy target'] || '-')}</p>
    </div>
    <p style="margin-top:14px"><span class="badge">Formato Ejecutivo PDF</span></p>
  </section>

  <section class="toc">
    <h2>Índice</h2>
    <ul>
      ${toc}
    </ul>

    <h2>Tabla de Métricas Objetivo</h2>
    <div class="kpi">
      <table>
        <thead><tr><th>Métrica</th><th>Objetivo</th></tr></thead>
        <tbody>
          ${metrics.map(m => `<tr><td>${esc(m.metric)}</td><td>${esc(m.target)}</td></tr>`).join('\n')}
        </tbody>
      </table>
    </div>
  </section>

  ${renderBody()}
</body>
</html>`;

fs.writeFileSync(htmlPath, html, 'utf8');
console.log('HTML generado:', htmlPath);
console.log('PDF destino:', pdfPath);
