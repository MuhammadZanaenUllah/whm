'use client';
import { useEffect, useState } from 'react';
import Header from '@/components/layout/Header';
import api, { getErrorMessage } from '@/lib/api';
import toast from 'react-hot-toast';
import { FileText, Search, RefreshCw } from 'lucide-react';

interface LogEntry { id: string; account_id: string | null; actor_username: string | null; target_username: string | null; action: string; ip_address: string; request_method: string; request_path: string; response_status: number; created_at: string; }

const METHOD_BADGE: Record<string, string> = { POST: 'badge-info', DELETE: 'badge-danger', PATCH: 'badge-warning', PUT: 'badge-warning', GET: 'badge-gray' };

export default function AuditPage() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ action: '', from: '', to: '' });

  const load = (p = 1, f = filters) => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(p), perPage: '50' });
    if (f.action) params.set('action', f.action);
    if (f.from) params.set('from', f.from);
    if (f.to) params.set('to', `${f.to} 23:59:59`);
    api.get(`/wshm/security/audit-log?${params}`)
      .then((r) => { setLogs(r.data.data || []); setTotal(r.data.meta?.total || 0); })
      .catch((err) => toast.error(getErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const STATUS_COLOR = (s: number) => s >= 500 ? 'text-red-500' : s >= 400 ? 'text-amber-500' : 'text-green-600';

  return (
    <>
      <Header title="Audit Log" subtitle="Immutable record of all admin actions" />
      <main className="p-6 flex-1">
        {/* Filters */}
        <div className="card p-4 mb-4 flex flex-wrap gap-3 items-end">
          <div className="flex flex-col">
            <label>Action (contains)</label>
            <input className="input input-sm" placeholder="wshm.account" value={filters.action} onChange={(e) => setFilters({ ...filters, action: e.target.value })} />
          </div>
          <div className="flex flex-col">
            <label>From Date</label>
            <input type="date" className="input input-sm" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} />
          </div>
          <div className="flex flex-col">
            <label>To Date</label>
            <input type="date" className="input input-sm" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} />
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => { setPage(1); load(1); }}><Search size={13} /> Search</button>
          <button className="btn btn-secondary btn-sm" onClick={() => { const empty = { action: '', from: '', to: '' }; setFilters(empty); setPage(1); load(1, empty); }}>Clear</button>
        </div>

        <div className="card">
          <div className="p-4 border-b border-slate-100 section-header">
            <div className="flex items-center gap-2"><FileText size={15} className="text-[#00DFAB]" /><span className="font-semibold text-slate-700 text-sm">{total.toLocaleString()} audit entries</span></div>
            <button className="btn btn-secondary btn-sm" onClick={() => load(page)}><RefreshCw size={13} /></button>
          </div>

          {loading ? <div className="flex justify-center py-12"><div style={{ width: 20, height: 20, border: '2px solid #e2e8f0', borderTopColor: '#00DFAB', borderRadius: '50%', animation: 'spin .7s linear infinite' }} /></div>
            : logs.length === 0 ? <div className="text-center py-10 text-slate-400 text-sm">No audit entries found</div>
            : (
              <div className="table-wrapper">
                <table>
                  <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Method</th><th>Path</th><th>Status</th><th>IP</th></tr></thead>
                  <tbody>
                    {logs.map((l) => (
                      <tr key={l.id}>
                        <td><span className="text-[11px] text-slate-400 whitespace-nowrap">{new Date(l.created_at).toLocaleString()}</span></td>
                        <td><span className="text-xs font-mono text-slate-600">{l.actor_username || '—'}</span></td>
                        <td><span className="text-xs font-mono text-slate-700 truncate-cell">{l.action}</span></td>
                        <td><span className={`badge ${METHOD_BADGE[l.request_method] || 'badge-gray'}`}>{l.request_method}</span></td>
                        <td><span className="text-xs font-mono text-slate-500 truncate-cell">{l.request_path}</span></td>
                        <td><span className={`text-xs font-bold ${STATUS_COLOR(l.response_status)}`}>{l.response_status}</span></td>
                        <td><span className="text-[11px] font-mono text-slate-400">{l.ip_address}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

          {total > 50 && (
            <div className="p-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-400">Showing {((page - 1) * 50) + 1}–{Math.min(page * 50, total)} of {total.toLocaleString()}</span>
              <div className="flex gap-2">
                <button className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => { setPage(p => p - 1); load(page - 1); }}>Previous</button>
                <button className="btn btn-secondary btn-sm" disabled={page * 50 >= total} onClick={() => { setPage(p => p + 1); load(page + 1); }}>Next</button>
              </div>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
