'use client';
import { useEffect, useState } from 'react';
import Header from '@/components/layout/Header';
import Modal from '@/components/ui/Modal';
import EmptyState from '@/components/ui/EmptyState';
import api, { getErrorMessage } from '@/lib/api';
import toast from 'react-hot-toast';
import { UserCheck, Plus, Shield } from 'lucide-react';

interface Reseller { id: string; username: string; email: string; primary_domain: string; status: string; acl_name: string | null; allocated_disk_mb: number; allocated_bandwidth_mb: number; max_accounts: number; }
interface Package { id: string; name: string; }

export default function ResellersPage() {
  const [resellers, setResellers] = useState<Reseller[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ username: '', domain: '', email: '', packageId: '', maxAccounts: 50, allocatedDiskMb: 204800, allocatedBandwidthMb: 2048000, canOversell: false });

  const load = () => {
    api.get('/wshm/resellers').then((r) => setResellers(r.data.data || [])).catch(() => {}).finally(() => setLoading(false));
    api.get('/wshm/packages').then((r) => setPackages(r.data.data || [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const handleCreate = async () => {
    setSaving(true);
    try {
      await api.post('/wshm/resellers', form);
      toast.success(`Reseller "${form.username}" created`); setShowCreate(false); load();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSaving(false); }
  };

  return (
    <>
      <Header title="Reseller Management" subtitle="Create and manage reseller accounts"
        actions={<button className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}><Plus size={13} /> New Reseller</button>} />
      <main className="p-6 flex-1">
        <div className="card">
          <div className="p-4 border-b border-slate-100 section-header">
            <div className="font-semibold text-slate-700 text-sm">{resellers.length} reseller{resellers.length !== 1 ? 's' : ''}</div>
          </div>
          {loading ? <div className="flex justify-center py-12"><div style={{ width: 24, height: 24, border: '2px solid #e2e8f0', borderTopColor: '#4669fa', borderRadius: '50%', animation: 'spin .7s linear infinite' }} /></div>
            : resellers.length === 0 ? <EmptyState icon={<UserCheck size={36} />} title="No resellers" description="Create reseller accounts to delegate hosting management" action={<button className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}><Plus size={13} /> New Reseller</button>} />
            : (
              <div className="table-wrapper">
                <table>
                  <thead><tr><th>Username</th><th>Domain</th><th>Email</th><th>Disk Alloc</th><th>Max Accounts</th><th>ACL</th><th>Status</th></tr></thead>
                  <tbody>
                    {resellers.map((r) => (
                      <tr key={r.id}>
                        <td><span className="font-mono font-medium text-slate-700">{r.username}</span></td>
                        <td><span className="text-sm text-slate-600">{r.primary_domain}</span></td>
                        <td><span className="text-xs text-slate-500">{r.email}</span></td>
                        <td><span className="text-sm">{r.allocated_disk_mb >= 1024 ? `${(r.allocated_disk_mb / 1024).toFixed(0)} GB` : `${r.allocated_disk_mb} MB`}</span></td>
                        <td><span className="text-sm">{r.max_accounts === 0 ? '∞' : r.max_accounts}</span></td>
                        <td><span className="badge badge-gray">{r.acl_name || 'default'}</span></td>
                        <td><span className={`badge ${r.status === 'active' ? 'badge-success' : 'badge-warning'}`}>{r.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </div>
      </main>

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create Reseller Account" size="lg"
        footer={<><button className="btn btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button><button className="btn btn-primary" onClick={handleCreate} disabled={saving || !form.username || !form.packageId}>{saving ? <span className="spinner" /> : 'Create Reseller'}</button></>}>
        <div className="space-y-4">
          <div className="form-row">
            <div className="form-group"><label>Username</label><input className="input font-mono" placeholder="reseller1" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></div>
            <div className="form-group"><label>Domain</label><input className="input" placeholder="reseller1.com" value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value })} /></div>
          </div>
          <div className="form-group"><label>Email</label><input type="email" className="input" placeholder="admin@reseller1.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div className="form-group"><label>Package</label>
            <select className="input" value={form.packageId} onChange={(e) => setForm({ ...form, packageId: e.target.value })}>
              <option value="">Select package…</option>
              {packages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div className="form-row">
            <div className="form-group"><label>Allocated Disk (MB)</label><input type="number" className="input" value={form.allocatedDiskMb} onChange={(e) => setForm({ ...form, allocatedDiskMb: +e.target.value })} /></div>
            <div className="form-group"><label>Max Sub-accounts</label><input type="number" className="input" placeholder="0=unlimited" value={form.maxAccounts} onChange={(e) => setForm({ ...form, maxAccounts: +e.target.value })} /></div>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={form.canOversell} onChange={(e) => setForm({ ...form, canOversell: e.target.checked })} />
            <span className="text-sm text-slate-600">Allow overselling (create accounts beyond allocated quota)</span>
          </label>
        </div>
      </Modal>
    </>
  );
}
