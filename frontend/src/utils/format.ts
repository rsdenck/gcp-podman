export function esc(v: any) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => {
    if (c === '&') return '&';
    if (c === '<') return '<';
    if (c === '>') return '>';
    if (c === '"') return '"';
    if (c === "'") return '\'';
    return c;
  });
}
export function statusPill(status: string) {
  const s = String(status || '').toUpperCase();
  let cls = 'badge';
  if (['RUNNING','ACTIVE','DONE','ENFORCED'].includes(s)) cls += ' badge-running';
  else if (['PROVISIONING','PENDING','NOT_ENFORCED'].includes(s)) cls += ' badge-provisioning';
  else if (['STOPPED','FAILED','DELETING','DISABLED'].includes(s)) cls += ' badge-stopped';
  return '<span class="' + cls + '">' + esc(status || 'UNKNOWN') + '</span>';
}
export function fmtCell(key: string, value: any) {
  if (key === 'status' || key === 'state' || key === 'enforcement') return statusPill(value);
  if (key === 'created' || key === 'createTime') return esc(String(value || '').replace('T', ' ').slice(0, 19));
  if (value === null || value === undefined || value === '') return '\u2014';
  return esc(value);
}
export function table(headers: string[], rows: string[][]) {
  return '<div class="table-wrap"><table><thead class="bg-[#f8f9fa]"><tr>' + headers.map(h => '<th class="text-left px-4 py-3 font-medium">' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' + rows.map(r => '<tr class="hover:bg-[#f8f9fa]">' + r.map(c => '<td class="px-4 py-3">' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
}
export function operationsTable(ops: Array<{action?:string;name?:string;zone?:string;location?:string;status?:string;created?:string}>) {
  return table(['Action','Resource','Location','Status','When'], ops.map(o => [
    '<code class="font-mono-code" style="font-size:11px">' + esc(o.action) + '</code>',
    esc(o.name || '\u2014'),
    esc(o.zone || o.location || 'global'),
    statusPill(o.status || 'DONE'),
    esc(String(o.created || '').replace('T', ' ').slice(0, 19))
  ]));
}
export function card(label: string, value: any, icon: string, sub?: string) {
  return '<div class="card stat"><span class="stat-icon material-symbols-outlined">' + icon + '</span><div class="stat-info"><span class="stat-label">' + esc(label) + '</span><span class="stat-value">' + esc(value) + '</span></div></div>';
}
export function empty(icon: string, title: string, hint: string) {
  return '<div class="empty"><span class="empty-icon material-symbols-outlined">' + icon + '</span><div class="font-google" style="font-size:16px">' + esc(title) + '</span><div style="font-size:12px;max-width:320px">' + esc(hint) + '</div></div>';
}
export function iconBtn(action: string, label: string, icon: string, attrs?: string | Record<string,string>) {
  let attrStr = '';
  if (typeof attrs === 'string') attrStr = attrs;
  else if (attrs) attrStr = Object.entries(attrs).map(([k,v]) => k + '="' + esc(v) + '"').join(' ');
  return '<button data-action="' + action + '" ' + attrStr + ' class="btn-icon" title="' + esc(label) + '"><span class="material-symbols-outlined">' + icon + '</span></button>';
}
