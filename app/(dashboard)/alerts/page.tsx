'use client';
import { useEffect, useState } from 'react';
import Header from '@/components/layout/Header';
import Modal from '@/components/ui/Modal';
import EmptyState from '@/components/ui/EmptyState';
import api, { getErrorMessage } from '@/lib/api';
import toast from 'react-hot-toast';
import { Bell, Plus, Trash2, Play, RefreshCw } from 'lucide-react';
import ConfirmDialog from '@/components/ui/ConfirmDialog';

interface Alert { id: string; name: string; metric: string; operator: string; threshold: number; channels: { type: string; target: string }[]; enabled: boolean; cooldown_minutes: number; last_triggered_at: string | null; }

const METRICS = ['cpu_percent','mem_percent','disk_percent','load_1m','net_in_kbs','net_out_kbs'];

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', metric: 'cpu_percent', operator: 'gt', threshold: 85, channels: [{ type: 'email', target: '' }], cooldownMinutes: 30 });
  const [deletingAlert, setDeletingAlert] = useState<string | null>(null);
  const [delLoading, setDelLoading] = useState(false);

  const load = (silent = false) => {
    if (!silent) setRefreshing(true);
    return api.get('/wshm/alerts')
      .then((r) => setAlerts(r.data.data || []))
      .catch(() => {})
      .finally(() => { setLoading(false); setRefreshing(false); });
  };

  useEffect(() => {
    load();
    const interval = setInterval(() => load(true), 30_000);
    return () => clearInterval(interval);
  }, []);

  const handleCreate = async () => {
    setSaving(true);
    try {
      await api.post('/wshm/alerts', form);
      toast.success('Alert threshold created'); setShowCreate(false); load();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSaving(false); }
  };

  const handleDeleteAlert = async () => {
    if (!deletingAlert || delLoading) return;
    setDelLoading(true);
    try {
      await api.delete(`/wshm/alerts/${deletingAlert}`);
      toast.success('Alert deleted');
      setDeletingAlert(null);
      load();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setDelLoading(false); }
  };

  const testAlert = async (id: string) => {
    try {
      await api.post(`/wshm/alerts/${id}/test`);
      toast.success('Test notification sent');
      load(true);
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const toggleEnabled = async (alert: Alert) => {
    try { await api.patch(`/wshm/alerts/${alert.id}`, { enabled: !alert.enabled }); toast.success(`Alert ${!alert.enabled ? 'enabled' : 'disabled'}`); load(); }
    catch (err) { toast.error(getErrorMessage(err)); }
  };

  return (
    <>
      <Header title="Alert Thresholds" subtitle="Get notified when server metrics exceed thresholds"
        actions={
          <div className="flex items-center gap-2">
            <button className="btn btn-secondary btn-sm" onClick={() => load()} disabled={refreshing}>
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}><Plus size={13} /> New Alert</button>
          </div>
        } />
      <main className="p-6 flex-1">
        <div className="card">
          <div className="p-4 border-b border-slate-100 section-header">
            <span className="font-semibold text-slate-700 text-sm">{alerts.length} alert threshold{alerts.length !== 1 ? 's' : ''}</span>
          </div>
          {loading ? <div className="flex justify-center py-12"><div style={{ width: 20, height: 20, border: '2px solid #e2e8f0', borderTopColor: '#4669fa', borderRadius: '50%', animation: 'spin .7s linear infinite' }} /></div>
            : alerts.length === 0 ? <EmptyState icon={<Bell size={36} />} title="No alerts configured" description="Get notified by email or webhook when CPU, memory, or disk exceeds thresholds" action={<button className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}><Plus size={13} /> New Alert</button>} />
            : (
              <div className="table-wrapper">
                <table>
                  <thead><tr><th>Name</th><th>Condition</th><th>Channels</th><th>Cooldown</th><th>Last Triggered</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>
                    {alerts.map((a) => (
                      <tr key={a.id}>
                        <td><span className="font-medium text-slate-700">{a.name}</span></td>
                        <td>
                          <span className="font-mono text-xs bg-slate-50 px-2 py-0.5 rounded text-slate-600">
                            {a.metric} {a.operator} {a.threshold}
                          </span>
                        </td>
                        <td>
                          <div className="flex gap-1 flex-wrap">
                            {a.channels.map((c, i) => <span key={i} className={`badge ${c.type === 'email' ? 'badge-info' : 'badge-purple'} text-[10px]`}>{c.type}: {c.target.slice(0, 20)}</span>)}
                          </div>
                        </td>
                        <td><span className="text-xs text-slate-500">{a.cooldown_minutes}m</span></td>
                        <td><span className="text-xs text-slate-400">{a.last_triggered_at ? new Date(a.last_triggered_at).toLocaleString() : 'Never'}</span></td>
                        <td>
                          <button onClick={() => toggleEnabled(a)} className={`badge cursor-pointer ${a.enabled ? 'badge-success' : 'badge-gray'}`}>
                            {a.enabled ? 'Active' : 'Paused'}
                          </button>
                        </td>
                        <td>
                          <div className="flex gap-1">
                            <button className="btn btn-icon btn-secondary text-slate-400" onClick={() => testAlert(a.id)} title="Send test notification"><Play size={12} /></button>
                            <button className="btn btn-icon btn-danger" onClick={() => setDeletingAlert(a.id)}><Trash2 size={13} /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </div>
      </main>

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create Alert Threshold" size="lg"
        footer={<><button className="btn btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button><button className="btn btn-primary" onClick={handleCreate} disabled={saving || !form.name}>{saving ? <span className="spinner" /> : 'Create Alert'}</button></>}>
        <div className="space-y-4">
          <div className="form-group"><label>Alert Name</label><input className="input" placeholder="High CPU" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="form-row">
            <div className="form-group"><label>Metric</label>
              <select className="input" value={form.metric} onChange={(e) => setForm({ ...form, metric: e.target.value })}>
                {METRICS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div className="form-group"><label>Operator</label>
              <select className="input" value={form.operator} onChange={(e) => setForm({ ...form, operator: e.target.value })}>
                <option value="gt">Greater than (&gt;)</option>
                <option value="lt">Less than (&lt;)</option>
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>Threshold Value</label><input type="number" className="input" value={form.threshold} onChange={(e) => setForm({ ...form, threshold: +e.target.value })} /></div>
            <div className="form-group"><label>Cooldown (minutes)</label><input type="number" className="input" value={form.cooldownMinutes} onChange={(e) => setForm({ ...form, cooldownMinutes: +e.target.value })} /></div>
          </div>
          <div>
            <label className="mb-2 block">Notification Channel</label>
            <div className="flex gap-2">
              <select className="input !w-40" value={form.channels[0].type} onChange={(e) => setForm({ ...form, channels: [{ ...form.channels[0], type: e.target.value }] })}>
                <option value="email">Email</option><option value="webhook">Webhook URL</option>
              </select>
              <input className="input flex-1" placeholder={form.channels[0].type === 'email' ? 'ops@example.com' : 'https://hooks.slack.com/...'} value={form.channels[0].target} onChange={(e) => setForm({ ...form, channels: [{ ...form.channels[0], target: e.target.value }] })} />
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deletingAlert}
        onClose={() => setDeletingAlert(null)}
        onConfirm={handleDeleteAlert}
        title="Delete Alert"
        message="Are you sure you want to delete this alert threshold?"
        confirmLabel="Delete"
        loading={delLoading}
        variant="danger"
      />
    </>
  );
}
