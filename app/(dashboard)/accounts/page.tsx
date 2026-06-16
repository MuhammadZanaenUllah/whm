'use client';
import { useEffect, useState } from 'react';
import Header from '@/components/layout/Header';
import Modal from '@/components/ui/Modal';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import EmptyState from '@/components/ui/EmptyState';
import api, { getErrorMessage } from '@/lib/api';
import toast from 'react-hot-toast';
import { Users, Plus, Trash2, PauseCircle, PlayCircle, Search, Filter, ExternalLink, TerminalSquare } from 'lucide-react';

interface Account { id: string; username: string; primaryDomain: string; email: string; status: string; role: string; packageId: string; createdAt: string; features: Record<string, boolean>; }
interface Package { id: string; name: string; }

const STATUS_BADGE: Record<string, string> = { active: 'badge-success', suspended: 'badge-warning', terminated: 'badge-danger', provisioning: 'badge-info' };

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [suspending, setSuspending] = useState<Account | null>(null);
  const [terminating, setTerminating] = useState<Account | null>(null);
  const [actionLoad, setActionLoad] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ username: '', domain: '', email: '', packageId: '', password: '' });

  const load = async (p = page, s = search, st = statusFilter) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(p), perPage: '25' });
      if (s) params.set('search', s);
      if (st) params.set('status', st);
      const res = await api.get(`/whm/accounts?${params}`);
      setAccounts(res.data.data || []);
      setTotal(res.data.meta?.total || 0);
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setLoading(false); }
  };

  const [isFirstRender, setIsFirstRender] = useState(true);

  useEffect(() => {
    api.get('/whm/packages').then((r) => setPackages(r.data.data || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (isFirstRender) {
      setIsFirstRender(false);
      load(page, search, statusFilter);
      return;
    }
    const timer = setTimeout(() => {
      load(page, search, statusFilter);
    }, 300);
    return () => clearTimeout(timer);
  }, [page, search, statusFilter]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    load(1, search, statusFilter);
  };

  const handleCreate = async () => {
    setSaving(true);
    try {
      const res = await api.post('/whm/accounts', form);
      toast.success(`Account "${form.username}" queued — Job: ${res.data.data.jobId}`);
      setShowCreate(false); setForm({ username: '', domain: '', email: '', packageId: '', password: '' }); load();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSaving(false); }
  };

  const handleSuspend = async () => {
    if (!suspending) return;
    setActionLoad(true);
    try {
      await api.post(`/whm/accounts/${suspending.id}/suspension`, { reason: 'Suspended by admin' });
      toast.success(`${suspending.username} suspended`); setSuspending(null); load();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setActionLoad(false); }
  };

  const handleUnsuspend = async (acc: Account) => {
    try {
      await api.delete(`/whm/accounts/${acc.id}/suspension`);
      toast.success(`${acc.username} unsuspended`); load();
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const handleTerminate = async () => {
    if (!terminating) return;
    setActionLoad(true);
    try {
      const res = await api.delete(`/whm/accounts/${terminating.id}`);
      toast.success(`Termination queued — Job: ${res.data.data.jobId}`); setTerminating(null); load();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setActionLoad(false); }
  };

  const toggleTerminal = async (acc: Account) => {
    const enabling = !acc.features?.terminal;
    try {
      const res = await api.patch(`/whm/accounts/${acc.id}/features`, { terminal: enabling });
      setAccounts((prev) => prev.map((a) => a.id === acc.id ? { ...a, features: res.data.data.features } : a));
      toast.success(`Terminal ${enabling ? 'enabled' : 'disabled'} for ${acc.username}`);
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const impersonate = async (acc: Account) => {
    try {
      const res = await api.post(`/whm/accounts/${acc.id}/impersonation`);
      const { token, accountId, username } = res.data.data;
      const cpanelUrl = process.env.NEXT_PUBLIC_CPANEL_URL || 'http://localhost:3001';
      const ssoUrl = `${cpanelUrl}/auth/sso?token=${encodeURIComponent(token)}&accountId=${encodeURIComponent(accountId)}&username=${encodeURIComponent(username)}&role=user`;
      window.open(ssoUrl, '_blank', 'noopener,noreferrer');
      toast.success(`Opened cPanel for ${username}`);
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const totalPages = Math.ceil(total / 25);

  return (
    <>
      <Header title="Account Management" subtitle={`${total} total accounts`}
        actions={<button className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}><Plus size={13} /> New Account</button>} />
      <main className="p-6 flex-1">
        <div className="card">
          <div className="p-4 border-b border-slate-100 flex flex-wrap gap-3">
            <form onSubmit={handleSearch} className="flex gap-2 flex-1 min-w-0">
              <div className="relative flex-1 max-w-xs">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input className="input input-sm" style={{ paddingLeft: '2.25rem' }} placeholder="Search username, domain, email…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
              </div>
              <button type="submit" className="btn btn-secondary btn-sm"><Filter size={13} /></button>
            </form>
            <div className="flex gap-2">
              {['', 'active', 'suspended', 'provisioning'].map((s) => (
                <button key={s} onClick={() => { setStatusFilter(s); setPage(1); }}
                  className={`btn btn-sm ${statusFilter === s ? 'btn-primary' : 'btn-secondary'}`}>
                  {s || 'All'}
                </button>
              ))}
            </div>
          </div>

          {loading ? <div className="flex justify-center py-12"><div className="spinner-dark" style={{ width: 24, height: 24, border: '2.5px solid #e2e8f0', borderTopColor: '#4669fa', borderRadius: '50%', animation: 'spin .7s linear infinite' }} /></div>
            : accounts.length === 0 ? <EmptyState icon={<Users size={36} />} title="No accounts found" action={<button className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}><Plus size={13} /> Create Account</button>} />
            : (
              <div className="table-wrapper">
                <table>
                  <thead><tr><th>Username</th><th>Domain</th><th>Email</th><th>Status</th><th>Role</th><th>Created</th><th>Actions</th></tr></thead>
                  <tbody>
                    {accounts.map((a) => (
                      <tr key={a.id}>
                        <td><span className="font-mono font-medium text-slate-700 text-sm">{a.username}</span></td>
                        <td><span className="text-sm text-slate-600">{a.primaryDomain}</span></td>
                        <td><span className="text-xs text-slate-500">{a.email}</span></td>
                        <td><span className={`badge ${STATUS_BADGE[a.status] || 'badge-gray'}`}>{a.status}</span></td>
                        <td><span className={`badge ${a.role === 'admin' ? 'badge-purple' : a.role === 'reseller' ? 'badge-info' : 'badge-gray'}`}>{a.role}</span></td>
                        <td><span className="text-xs text-slate-400">{new Date(a.createdAt).toLocaleDateString()}</span></td>
                        <td>
                          <div className="flex gap-1">
                            {a.status === 'active' && a.role !== 'admin' && (
                              <button className="btn btn-icon btn-warning" onClick={() => setSuspending(a)} title="Suspend"><PauseCircle size={13} /></button>
                            )}
                            {a.status === 'suspended' && (
                              <button className="btn btn-icon btn-success" onClick={() => handleUnsuspend(a)} title="Unsuspend"><PlayCircle size={13} /></button>
                            )}
                            {a.role !== 'admin' && (
                              <button
                                className={`btn btn-icon ${a.features?.terminal ? 'btn-success' : 'btn-secondary text-slate-400'}`}
                                onClick={() => toggleTerminal(a)}
                                title={a.features?.terminal ? 'Disable Terminal' : 'Enable Terminal'}
                              >
                                <TerminalSquare size={13} />
                              </button>
                            )}
                            <button className="btn btn-icon btn-secondary text-slate-400" onClick={() => impersonate(a)} title="Open in cPanel"><ExternalLink size={13} /></button>
                            {a.role !== 'admin' && (
                              <button className="btn btn-icon btn-danger" onClick={() => setTerminating(a)} title="Terminate"><Trash2 size={13} /></button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="p-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-400">Showing {((page - 1) * 25) + 1}–{Math.min(page * 25, total)} of {total}</span>
              <div className="flex gap-2">
                <button className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => { setPage(p => p - 1); load(page - 1); }}>Previous</button>
                <button className="btn btn-secondary btn-sm" disabled={page >= totalPages} onClick={() => { setPage(p => p + 1); load(page + 1); }}>Next</button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Create Account Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create Hosting Account" size="lg"
        footer={<><button className="btn btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button><button className="btn btn-primary" onClick={handleCreate} disabled={saving || !form.username || !form.domain || !form.packageId}>{saving ? <span className="spinner" /> : 'Create Account'}</button></>}>
        <div className="space-y-4">
          <div className="form-row">
            <div className="form-group"><label>Username</label><input className="input font-mono" placeholder="john" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })} /></div>
            <div className="form-group"><label>Primary Domain</label><input className="input" placeholder="johnsite.com" value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value })} /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>Email</label><input type="email" className="input" placeholder="john@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div className="form-group"><label>Password (optional — auto-generated if empty)</label><input type="password" className="input" placeholder="leave blank to auto-generate" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
          </div>
          <div className="form-group"><label>Package</label>
            <select className="input" value={form.packageId} onChange={(e) => setForm({ ...form, packageId: e.target.value })}>
              <option value="">Select a package…</option>
              {packages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div className="p-3 bg-blue-50 rounded-lg text-xs text-blue-600">Account creation is async — it provisions a Linux user, Apache vhost, and DNS zone (~30s). Monitor progress via the job ID returned.</div>
        </div>
      </Modal>

      <ConfirmDialog open={!!suspending} onClose={() => setSuspending(null)} onConfirm={handleSuspend} loading={actionLoad} variant="warning" confirmLabel="Suspend" title="Suspend Account" message={`Suspend "${suspending?.username}" (${suspending?.primaryDomain})? Their site will become inaccessible.`} />
      <ConfirmDialog open={!!terminating} onClose={() => setTerminating(null)} onConfirm={handleTerminate} loading={actionLoad} title="Terminate Account" message={`PERMANENTLY terminate "${terminating?.username}"? This deletes all files, databases, and DNS zones. This action cannot be undone.`} />
    </>
  );
}
