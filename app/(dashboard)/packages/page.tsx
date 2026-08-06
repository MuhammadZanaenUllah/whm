'use client';
import { useEffect, useState } from 'react';
import Header from '@/components/layout/Header';
import Modal from '@/components/ui/Modal';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import EmptyState from '@/components/ui/EmptyState';
import api, { getErrorMessage } from '@/lib/api';
import toast from 'react-hot-toast';
import { Package, Plus, Trash2, Edit3, HardDrive, Users } from 'lucide-react';

interface Pkg { id: string; name: string; disk_mb: number; bandwidth_mb: number; max_email_accounts: number; max_databases: number; max_ftp_accounts: number; php_versions: string; price_monthly: string | null; is_active: boolean; is_reseller_plan: boolean; }

const defaultForm = { name: '', diskMb: 10240, bandwidthMb: 102400, maxEmailAccounts: 25, maxDatabases: 10, maxFtpAccounts: 10, maxSubdomains: 25, maxAddonDomains: 5, maxParkedDomains: 5, maxCronJobs: 10, maxMailingLists: 5, phpVersions: ['8.2','8.3','8.4'], featureList: { nodeManager: false, gitDeploy: false, appInstaller: true }, priceMonthly: '', isResellerPlan: false };

export default function PackagesPage() {
  const [packages, setPackages] = useState<Pkg[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [deleting, setDeleting] = useState<Pkg | null>(null);
  const [saving, setSaving] = useState(false);
  const [delLoad, setDelLoad] = useState(false);
  const [form, setForm] = useState(defaultForm);

  const load = () => api.get('/wshm/packages').then((r) => setPackages(r.data.data || [])).catch(() => {}).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const handleCreate = async () => {
    setSaving(true);
    try {
      await api.post('/wshm/packages', { ...form, priceMonthly: form.priceMonthly ? Number(form.priceMonthly) : undefined });
      toast.success(`Package "${form.name}" created`); setShowCreate(false); setForm(defaultForm); load();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDelLoad(true);
    try {
      await api.delete(`/wshm/packages/${deleting.id}`);
      toast.success('Package deleted'); setDeleting(null); load();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setDelLoad(false); }
  };

  const fmt = (mb: number) => mb >= 1024 ? `${(mb / 1024).toFixed(0)} GB` : `${mb} MB`;

  return (
    <>
      <Header title="Package Management" subtitle="Create and manage hosting plan templates"
        actions={<button className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}><Plus size={13} /> New Package</button>} />
      <main className="p-6 flex-1">
        <div className="card">
          <div className="p-4 border-b border-slate-100 section-header">
            <div className="font-semibold text-slate-700 text-sm">{packages.length} package{packages.length !== 1 ? 's' : ''}</div>
          </div>
          {loading ? <div className="flex justify-center py-12"><div className="spinner-dark" style={{ width: 24, height: 24, border: '2px solid #e2e8f0', borderTopColor: '#4669fa', borderRadius: '50%', animation: 'spin .7s linear infinite' }} /></div>
            : packages.length === 0 ? <EmptyState icon={<Package size={36} />} title="No packages" description="Create a hosting package to assign to accounts" action={<button className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}><Plus size={13} /> New Package</button>} />
            : (
              <div className="table-wrapper">
                <table>
                  <thead><tr><th>Name</th><th>Disk</th><th>Bandwidth</th><th>Email</th><th>Databases</th><th>PHP Versions</th><th>Price</th><th>Type</th><th></th></tr></thead>
                  <tbody>
                    {packages.map((p) => (
                      <tr key={p.id}>
                        <td><span className="font-semibold text-slate-800">{p.name}</span></td>
                        <td><div className="flex items-center gap-1"><HardDrive size={12} className="text-slate-400" /><span className="text-sm">{fmt(p.disk_mb)}</span></div></td>
                        <td><span className="text-sm">{fmt(p.bandwidth_mb)}</span></td>
                        <td><span className="text-sm">{p.max_email_accounts === -1 ? '∞' : p.max_email_accounts}</span></td>
                        <td><span className="text-sm">{p.max_databases === -1 ? '∞' : p.max_databases}</span></td>
                        <td><div className="flex gap-1 flex-wrap">{p.php_versions.split(',').map((v) => <span key={v} className="badge badge-info text-[10px]">PHP {v.trim()}</span>)}</div></td>
                        <td><span className="text-sm">{p.price_monthly ? `$${p.price_monthly}/mo` : 'Free'}</span></td>
                        <td><span className={`badge ${p.is_reseller_plan ? 'badge-purple' : 'badge-gray'}`}>{p.is_reseller_plan ? 'Reseller' : 'Standard'}</span></td>
                        <td>
                          <button className="btn btn-icon btn-danger" onClick={() => setDeleting(p)}><Trash2 size={13} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </div>
      </main>

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create Hosting Package" size="lg"
        footer={<><button className="btn btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button><button className="btn btn-primary" onClick={handleCreate} disabled={saving || !form.name}>{saving ? <span className="spinner" /> : 'Create Package'}</button></>}>
        <div className="space-y-4">
          <div className="form-row">
            <div className="form-group"><label>Package Name</label><input className="input" placeholder="Basic" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="form-group"><label>Monthly Price ($)</label><input type="number" className="input" placeholder="5.99" value={form.priceMonthly} onChange={(e) => setForm({ ...form, priceMonthly: e.target.value })} /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>Disk (MB)</label><input type="number" className="input" value={form.diskMb} onChange={(e) => setForm({ ...form, diskMb: +e.target.value })} /></div>
            <div className="form-group"><label>Bandwidth (MB)</label><input type="number" className="input" value={form.bandwidthMb} onChange={(e) => setForm({ ...form, bandwidthMb: +e.target.value })} /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>Max Email Accounts</label><input type="number" className="input" value={form.maxEmailAccounts} onChange={(e) => setForm({ ...form, maxEmailAccounts: +e.target.value })} /></div>
            <div className="form-group"><label>Max Databases</label><input type="number" className="input" value={form.maxDatabases} onChange={(e) => setForm({ ...form, maxDatabases: +e.target.value })} /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>Max Subdomains</label><input type="number" className="input" value={form.maxSubdomains} onChange={(e) => setForm({ ...form, maxSubdomains: +e.target.value })} /></div>
            <div className="form-group"><label>Max Addon Domains</label><input type="number" className="input" value={form.maxAddonDomains} onChange={(e) => setForm({ ...form, maxAddonDomains: +e.target.value })} /></div>
          </div>
          <div>
            <label>PHP Versions</label>
            <div className="flex gap-2 flex-wrap">
              {['8.1','8.2','8.3','8.4'].map((v) => (
                <label key={v} className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={form.phpVersions.includes(v)} onChange={(e) => setForm({ ...form, phpVersions: e.target.checked ? [...form.phpVersions, v] : form.phpVersions.filter((x) => x !== v) })} />
                  <span className="text-sm text-slate-600">PHP {v}</span>
                </label>
              ))}
            </div>
          </div>
          <div>
            <label>Features</label>
            <div className="flex gap-4 flex-wrap">
              {Object.entries(form.featureList).map(([k, v]) => (
                <label key={k} className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={v} onChange={(e) => setForm({ ...form, featureList: { ...form.featureList, [k]: e.target.checked } })} />
                  <span className="text-sm text-slate-600 capitalize">{k.replace(/([A-Z])/g, ' $1')}</span>
                </label>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={form.isResellerPlan} onChange={(e) => setForm({ ...form, isResellerPlan: e.target.checked })} />
            <span className="text-sm text-slate-600">This is a reseller plan</span>
          </label>
        </div>
      </Modal>

      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={handleDelete} loading={delLoad} title="Delete Package" message={`Delete package "${deleting?.name}"? This cannot be done if active accounts are using it.`} />
    </>
  );
}
