'use client';
import { useEffect, useState } from 'react';
import Header from '@/components/layout/Header';
import Modal from '@/components/ui/Modal';
import EmptyState from '@/components/ui/EmptyState';
import api, { getErrorMessage } from '@/lib/api';
import toast from 'react-hot-toast';
import { HardDrive, Plus, Trash2, CheckCircle, XCircle, Loader, Clock, RefreshCw, MapPin } from 'lucide-react';
import React from 'react';
import ConfirmDialog from '@/components/ui/ConfirmDialog';

interface Backup { id: string; name: string; type: string; status: string; size_bytes: number; completed_at: string | null; created_at: string; destination_name: string; account_id: string | null; }
interface Destination { id: string; name: string; type: string; is_default: boolean; }

const STATUS_ICON: Record<string, React.ReactNode> = {
  completed: <CheckCircle size={13} className="text-green-500" />,
  failed: <XCircle size={13} className="text-red-500" />,
  running: <Loader size={13} className="text-amber-500 animate-spin" />,
  pending: <Clock size={13} className="text-slate-400" />,
};

function fmtBytes(b: number) {
  if (!b) return '—';
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1)} MB`;
  return `${(b / 1024 ** 3).toFixed(2)} GB`;
}

export default function BackupsPage() {
  const [tab, setTab] = useState<'backups'|'destinations'>('backups');
  const [backups, setBackups] = useState<Backup[]>([]);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddDest, setShowAddDest] = useState(false);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [backupType, setBackupType] = useState('full');
  const [destForm, setDestForm] = useState({ name: '', type: 's3', config: { bucket: '', region: 'us-east-1', accessKeyId: '', secretAccessKey: '' }, isDefault: false });
  const [deletingBackup, setDeletingBackup] = useState<string | null>(null);
  const [delLoading, setDelLoading] = useState(false);

  const load = () => {
    api.get('/wshm/backups').then((r) => setBackups(r.data.data || [])).catch(() => {});
    api.get('/wshm/backups/destinations').then((r) => setDestinations(r.data.data || [])).catch(() => {}).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const createBackup = async () => {
    setCreating(true);
    try {
      const res = await api.post('/wshm/backups/create', { type: backupType });
      toast.success(`Backup started — Job: ${res.data.data.jobId}`);
      setTimeout(load, 2000);
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setCreating(false); }
  };

  const handleDeleteBackup = async () => {
    if (!deletingBackup || delLoading) return;
    setDelLoading(true);
    try {
      await api.delete(`/wshm/backups/${deletingBackup}`);
      toast.success('Backup deleted');
      setDeletingBackup(null);
      load();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setDelLoading(false); }
  };

  const addDestination = async () => {
    setSaving(true);
    try {
      await api.post('/wshm/backups/destinations', { ...destForm, config: destForm.config });
      toast.success('Destination added'); setShowAddDest(false); load();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSaving(false); }
  };

  return (
    <>
      <Header title="Backup Management" subtitle="Configure destinations, schedules and manage backups" />
      <main className="p-6 flex-1 space-y-4">
        {/* Create backup */}
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-3"><Plus size={15} className="text-[#4669fa]" /><span className="font-semibold text-slate-700 text-sm">Create Server Backup</span></div>
          <div className="flex gap-3 items-end flex-wrap">
            <div>
              <label className="mb-1 block">Backup Type</label>
              <select className="input w-auto" value={backupType} onChange={(e) => setBackupType(e.target.value)}>
                <option value="full">Full (all accounts)</option>
                <option value="homedir">Home directories</option>
                <option value="databases">Databases only</option>
                <option value="email">Email only</option>
              </select>
            </div>
            <button className="btn btn-primary" onClick={createBackup} disabled={creating}>
              {creating ? <span className="spinner" /> : <><HardDrive size={14} /> Create Backup</>}
            </button>
            <button className="btn btn-secondary btn-sm" onClick={load}><RefreshCw size={13} /></button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 bg-slate-200/50 p-1 rounded-xl max-w-max border border-slate-200/30 backdrop-blur-sm mb-6 shadow-sm">
          {(['backups', 'destinations'] as const).map((t) => {
            const isActive = tab === t;
            let icon = <HardDrive size={14} className={isActive ? 'text-[#00DFAB]' : 'text-slate-500'} />;
            let label = `Backups (${backups.length})`;
            if (t === 'destinations') {
              icon = <MapPin size={14} className={isActive ? 'text-[#00DFAB]' : 'text-slate-500'} />;
              label = `Destinations (${destinations.length})`;
            }
            return (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all duration-200 ${
                  isActive
                    ? 'bg-white text-slate-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-800 hover:bg-white/40'
                }`}
              >
                {icon}
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {tab === 'backups' && (
          <div className="card">
            {loading ? <div className="flex justify-center py-12"><div style={{ width: 20, height: 20, border: '2px solid #e2e8f0', borderTopColor: '#4669fa', borderRadius: '50%', animation: 'spin .7s linear infinite' }} /></div>
              : backups.length === 0 ? <EmptyState icon={<HardDrive size={36} />} title="No backups" description="Create a backup using the form above" />
              : (
                <div className="table-wrapper">
                  <table>
                    <thead><tr><th>Name</th><th>Type</th><th>Destination</th><th>Size</th><th>Status</th><th>Created</th><th></th></tr></thead>
                  <tbody>
                    {backups.map((b) => (
                      <tr key={b.id}>
                        <td><span className="text-xs font-mono truncate-cell text-slate-600">{b.name}</span></td>
                        <td><span className="badge badge-gray capitalize">{b.type}</span></td>
                        <td><span className="text-xs text-slate-500">{b.destination_name || 'local'}</span></td>
                        <td><span className="text-xs text-slate-500">{fmtBytes(b.size_bytes)}</span></td>
                        <td>
                          <div className="flex items-center gap-1.5">
                            {STATUS_ICON[b.status] || <Clock size={13} />}
                            <span className={`badge ${b.status === 'completed' ? 'badge-success' : b.status === 'running' ? 'badge-warning' : b.status === 'failed' ? 'badge-danger' : 'badge-gray'}`}>{b.status}</span>
                          </div>
                        </td>
                        <td><span className="text-xs text-slate-400">{new Date(b.created_at).toLocaleString()}</span></td>
                        <td><button className="btn btn-icon btn-danger" onClick={() => setDeletingBackup(b.id)}><Trash2 size={13} /></button></td>
                      </tr>
                    ))}
                  </tbody>
                  </table>
                </div>
              )}
          </div>
        )}

        {tab === 'destinations' && (
          <div className="card">
            <div className="p-4 border-b border-slate-100 section-header">
              <span className="font-semibold text-slate-700 text-sm">{destinations.length} destinations</span>
              <button className="btn btn-primary btn-sm" onClick={() => setShowAddDest(true)}><Plus size={13} /> Add Destination</button>
            </div>
            {destinations.length === 0 ? <EmptyState icon={<HardDrive size={36} />} title="No destinations" description="Add S3, SFTP, or Backblaze B2 backup destinations" action={<button className="btn btn-primary btn-sm" onClick={() => setShowAddDest(true)}><Plus size={13} /> Add Destination</button>} />
              : (
                <div className="table-wrapper">
                  <table>
                    <thead><tr><th>Name</th><th>Type</th><th>Default</th></tr></thead>
                    <tbody>
                      {destinations.map((d) => (
                        <tr key={d.id}>
                          <td><span className="font-medium text-slate-700">{d.name}</span></td>
                          <td><span className="badge badge-info uppercase">{d.type}</span></td>
                          <td>{d.is_default && <span className="badge badge-success">Default</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
          </div>
        )}
      </main>

      <Modal open={showAddDest} onClose={() => setShowAddDest(false)} title="Add Backup Destination" size="lg"
        footer={<><button className="btn btn-secondary" onClick={() => setShowAddDest(false)}>Cancel</button><button className="btn btn-primary" onClick={addDestination} disabled={saving}>{saving ? <span className="spinner" /> : 'Add Destination'}</button></>}>
        <div className="space-y-4">
          <div className="form-row">
            <div className="form-group"><label>Name</label><input className="input" placeholder="S3 Primary" value={destForm.name} onChange={(e) => setDestForm({ ...destForm, name: e.target.value })} /></div>
            <div className="form-group"><label>Type</label>
              <select className="input" value={destForm.type} onChange={(e) => setDestForm({ ...destForm, type: e.target.value })}>
                <option value="s3">Amazon S3</option><option value="b2">Backblaze B2</option><option value="sftp">SFTP</option><option value="local">Local</option>
              </select>
            </div>
          </div>
          {destForm.type === 's3' && (
            <>
              <div className="form-row">
                <div className="form-group"><label>Bucket</label><input className="input font-mono" placeholder="my-backups" value={destForm.config.bucket} onChange={(e) => setDestForm({ ...destForm, config: { ...destForm.config, bucket: e.target.value } })} /></div>
                <div className="form-group"><label>Region</label><input className="input" placeholder="us-east-1" value={destForm.config.region} onChange={(e) => setDestForm({ ...destForm, config: { ...destForm.config, region: e.target.value } })} /></div>
              </div>
              <div className="form-group"><label>Access Key ID</label><input className="input font-mono text-sm" value={destForm.config.accessKeyId} onChange={(e) => setDestForm({ ...destForm, config: { ...destForm.config, accessKeyId: e.target.value } })} /></div>
              <div className="form-group"><label>Secret Access Key</label><input type="password" className="input font-mono text-sm" value={destForm.config.secretAccessKey} onChange={(e) => setDestForm({ ...destForm, config: { ...destForm.config, secretAccessKey: e.target.value } })} /></div>
            </>
          )}
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={destForm.isDefault} onChange={(e) => setDestForm({ ...destForm, isDefault: e.target.checked })} />
            <span className="text-sm text-slate-600">Set as default destination</span>
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deletingBackup}
        onClose={() => setDeletingBackup(null)}
        onConfirm={handleDeleteBackup}
        title="Delete Backup"
        message="Are you sure you want to delete this backup? This action is irreversible."
        confirmLabel="Delete"
        loading={delLoading}
        variant="danger"
      />
    </>
  );
}
