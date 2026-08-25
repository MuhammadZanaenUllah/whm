'use client';
import { useEffect, useState } from 'react';
import Header from '@/components/layout/Header';
import Modal from '@/components/ui/Modal';
import api, { getErrorMessage } from '@/lib/api';
import toast from 'react-hot-toast';
import { Shield, Plus, Trash2, Ban, CheckCircle, Search, AlertTriangle, Eye, ShieldCheck, ShieldOff, KeyRound } from 'lucide-react';
import ConfirmDialog from '@/components/ui/ConfirmDialog';

interface FirewallRule { id: string; description: string; type: string; protocol: string; source_ip: string | null; port: string; enabled: boolean; }
interface ScanResult { id: string; scan_type: string; status: string; findings: unknown; started_at: string; completed_at: string | null; }
interface ScanFindings { threats?: string[]; report?: string; output?: string; error?: string; }
interface ModsecStatus { enabled: boolean; rulesDir?: string; }
interface ModsecRule { name: string; enabled: boolean; path: string; }
interface SshConfig {
  PermitRootLogin: string | null; PasswordAuthentication: string | null; PubkeyAuthentication: string | null;
  Port: string | null; MaxAuthTries: string | null; AllowUsers: string | null;
  X11Forwarding: string | null; ClientAliveInterval: string | null;
}

export default function SecurityPage() {
  const [tab, setTab] = useState<'firewall' | 'fail2ban' | 'modsec' | 'ssh' | 'scans'>('firewall');
  const [rules, setRules] = useState<FirewallRule[]>([]);
  const [scans, setScans] = useState<ScanResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [showAddRule, setShowAddRule] = useState(false);
  const [saving, setSaving] = useState(false);
  const [f2bStatus, setF2bStatus] = useState<string>('');
  const [banForm, setBanForm] = useState({ ip: '', jail: 'sshd' });
  const [ruleForm, setRuleForm] = useState({ description: '', type: 'deny', protocol: 'tcp', sourceIp: '', port: 'all' });
  const [deletingRule, setDeletingRule] = useState<string | null>(null);
  const [delLoading, setDelLoading] = useState(false);
  const [selectedScan, setSelectedScan] = useState<(ScanResult & { findings: ScanFindings }) | null>(null);
  const [scanDetailLoading, setScanDetailLoading] = useState(false);
  const [modsecStatus, setModsecStatus] = useState<ModsecStatus | null>(null);
  const [modsecRules, setModsecRules] = useState<ModsecRule[]>([]);
  const [modsecLoading, setModsecLoading] = useState(false);
  const [togglingRule, setTogglingRule] = useState<string | null>(null);
  const [sshConfig, setSshConfig] = useState<SshConfig | null>(null);
  const [sshForm, setSshForm] = useState<Partial<SshConfig>>({});
  const [sshLoading, setSshLoading] = useState(false);
  const [sshSaving, setSshSaving] = useState(false);
  const [showSshConfirm, setShowSshConfirm] = useState(false);

  const loadRules = () => api.get('/wshm/firewall/db-rules').then((r) => setRules(r.data.data || [])).catch((err) => toast.error('Failed to load rules: ' + getErrorMessage(err)));
  const loadScans = () => api.get('/wshm/security/scans').then((r) => setScans(r.data.data || [])).finally(() => setLoading(false));
  const loadF2b = () => api.get('/wshm/fail2ban/status').then((r) => setF2bStatus(r.data.data?.raw || '')).catch((err) => toast.error('Failed to load fail2ban status: ' + getErrorMessage(err)));
  const loadModsec = () => {
    setModsecLoading(true);
    Promise.all([
      api.get('/wshm/modsec/status').then((r) => setModsecStatus(r.data.data)),
      api.get('/wshm/modsec/rules').then((r) => setModsecRules(r.data.data?.rules || [])),
    ])
      .catch((err) => toast.error('Failed to load ModSecurity info: ' + getErrorMessage(err)))
      .finally(() => setModsecLoading(false));
  };

  const loadSsh = () => {
    setSshLoading(true);
    api.get('/wshm/ssh/config')
      .then((r) => { setSshConfig(r.data.data); setSshForm(r.data.data); })
      .catch((err) => toast.error('Failed to load SSH config: ' + getErrorMessage(err)))
      .finally(() => setSshLoading(false));
  };

  const changedSshFields = (): Record<string, string> => {
    const changes: Record<string, string> = {};
    if (!sshConfig) return changes;
    for (const key of Object.keys(sshForm) as (keyof SshConfig)[]) {
      const val = sshForm[key];
      if (val != null && val !== '' && val !== sshConfig[key]) changes[key] = val;
    }
    return changes;
  };

  const saveSshConfig = async () => {
    const changes = changedSshFields();
    if (Object.keys(changes).length === 0) { setShowSshConfirm(false); return; }
    setSshSaving(true);
    try {
      const r = await api.patch('/wshm/ssh/config', changes);
      setSshConfig(r.data.data); setSshForm(r.data.data);
      toast.success('SSH config updated and sshd reloaded');
      setShowSshConfirm(false);
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSshSaving(false); }
  };

  useEffect(() => { loadRules(); }, []);

  useEffect(() => {
    if (tab === 'scans' && scans.length === 0) { setLoading(true); loadScans(); }
    if (tab === 'fail2ban') loadF2b();
    if (tab === 'modsec') loadModsec();
    if (tab === 'ssh' && !sshConfig) loadSsh();
  }, [tab]);

  useEffect(() => {
    if (tab !== 'scans') return;
    const hasRunning = scans.some((s) => s.status === 'running');
    if (!hasRunning) return;
    const id = setInterval(loadScans, 5_000);
    return () => clearInterval(id);
  }, [tab, scans]);

  const addRule = async () => {
    setSaving(true);
    try {
      await api.post('/wshm/firewall/db-rules', ruleForm);
      toast.success('Firewall rule added'); setShowAddRule(false); loadRules();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSaving(false); }
  };

  const handleDeleteRule = async () => {
    if (!deletingRule || delLoading) return;
    setDelLoading(true);
    try {
      await api.delete(`/wshm/firewall/db-rules/${deletingRule}`);
      toast.success('Rule deleted'); setDeletingRule(null); loadRules();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setDelLoading(false); }
  };

  const banIP = async () => {
    if (!banForm.ip) return;
    try { await api.post('/wshm/fail2ban/ban', banForm); toast.success(`${banForm.ip} banned in ${banForm.jail}`); }
    catch (err) { toast.error(getErrorMessage(err)); }
  };

  const toggleModsecRule = async (rule: ModsecRule) => {
    setTogglingRule(rule.name);
    try {
      await api.patch(`/wshm/modsec/rules/${encodeURIComponent(rule.name)}`, { enabled: !rule.enabled });
      toast.success(`${rule.name} ${!rule.enabled ? 'enabled' : 'disabled'}`);
      setModsecRules((prev) => prev.map((r) => (r.name === rule.name ? { ...r, enabled: !rule.enabled } : r)));
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setTogglingRule(null); }
  };

  const triggerScan = async (type: 'clamav' | 'rkhunter' | 'aide') => {
    try {
      await api.post('/wshm/security/scan', { type });
      toast.success(`${type} scan started`);
      setTimeout(loadScans, 2000);
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const viewScan = async (id: string) => {
    setScanDetailLoading(true);
    setSelectedScan(null);
    try {
      const r = await api.get(`/wshm/security/scans/${id}`);
      setSelectedScan(r.data.data);
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setScanDetailLoading(false); }
  };

  const STATUS_BADGE: Record<string, string> = {
    clean: 'badge-success', threats_found: 'badge-danger', running: 'badge-warning', error: 'badge-danger',
  };
  const SCAN_LABEL: Record<string, string> = { rkhunter: 'Rootkit Hunter', aide: 'AIDE Check', clamav: 'ClamAV' };

  return (
    <>
      <Header title="Security & Firewall" subtitle="Firewall rules, fail2ban, and security scans" />
      <main className="p-6 flex-1">
        <div className="flex flex-wrap gap-1 bg-slate-200/50 p-1 rounded-xl max-w-max border border-slate-200/30 backdrop-blur-sm mb-6 shadow-sm">
          {(['firewall', 'fail2ban', 'modsec', 'ssh', 'scans'] as const).map((t) => {
            const isActive = tab === t;
            const icon = t === 'fail2ban'
              ? <Ban size={14} className={isActive ? 'text-[#00DFAB]' : 'text-slate-500'} />
              : t === 'scans'
                ? <Search size={14} className={isActive ? 'text-[#00DFAB]' : 'text-slate-500'} />
                : t === 'modsec'
                  ? <ShieldCheck size={14} className={isActive ? 'text-[#00DFAB]' : 'text-slate-500'} />
                  : t === 'ssh'
                    ? <KeyRound size={14} className={isActive ? 'text-[#00DFAB]' : 'text-slate-500'} />
                    : <Shield size={14} className={isActive ? 'text-[#00DFAB]' : 'text-slate-500'} />;
            const label = t === 'fail2ban' ? 'Fail2ban' : t === 'scans' ? 'Security Scans' : t === 'modsec' ? 'ModSecurity' : t === 'ssh' ? 'SSH' : 'Firewall';
            return (
              <button key={t} onClick={() => setTab(t)}
                className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all duration-200 ${isActive ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-600 hover:text-slate-800 hover:bg-white/40'}`}>
                {icon}<span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Firewall */}
        {tab === 'firewall' && (
          <div className="card">
            <div className="p-4 border-b border-slate-100 section-header">
              <span className="font-semibold text-slate-700 text-sm">{rules.length} persistent rules</span>
              <button className="btn btn-primary btn-sm" onClick={() => setShowAddRule(true)}><Plus size={13} /> Add Rule</button>
            </div>
            {rules.length === 0
              ? <div className="text-center py-10 text-slate-400 text-sm">No persisted rules. Live nftables rules are managed by the OS.</div>
              : (
                <div className="table-wrapper">
                  <table>
                    <thead><tr><th>Description</th><th>Type</th><th>Protocol</th><th>Source IP</th><th>Port</th><th>Enabled</th><th /></tr></thead>
                    <tbody>
                      {rules.map((r) => (
                        <tr key={r.id}>
                          <td><span className="text-sm font-medium text-slate-700">{r.description}</span></td>
                          <td><span className={`badge ${r.type === 'allow' ? 'badge-success' : 'badge-danger'}`}>{r.type}</span></td>
                          <td><span className="badge badge-gray">{r.protocol}</span></td>
                          <td><span className="text-xs font-mono text-slate-500">{r.source_ip || 'any'}</span></td>
                          <td><span className="text-xs font-mono text-slate-500">{r.port}</span></td>
                          <td><span className={`badge ${r.enabled ? 'badge-success' : 'badge-gray'}`}>{r.enabled ? 'Active' : 'Off'}</span></td>
                          <td><button className="btn btn-icon btn-danger" onClick={() => setDeletingRule(r.id)}><Trash2 size={13} /></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
          </div>
        )}

        {/* Fail2ban */}
        {tab === 'fail2ban' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="card p-5">
              <div className="flex items-center gap-2 mb-3"><Ban size={15} className="text-red-500" /><span className="font-semibold text-slate-700 text-sm">Ban / Unban IP</span></div>
              <div className="space-y-3">
                <div className="form-group"><label>IP Address</label><input className="input" placeholder="1.2.3.4" value={banForm.ip} onChange={(e) => setBanForm({ ...banForm, ip: e.target.value })} /></div>
                <div className="form-group"><label>Jail</label>
                  <select className="input" value={banForm.jail} onChange={(e) => setBanForm({ ...banForm, jail: e.target.value })}>
                    {['sshd', 'apache-auth', 'nginx-http-auth', 'recidive', 'postfix'].map((j) => <option key={j}>{j}</option>)}
                  </select>
                </div>
                <div className="flex gap-2">
                  <button className="btn btn-danger flex-1" onClick={banIP}><Ban size={13} /> Ban IP</button>
                  <button className="btn btn-success flex-1" onClick={() => api.delete('/wshm/fail2ban/ban', { data: banForm }).then(() => toast.success('IP unbanned')).catch((e) => toast.error(getErrorMessage(e)))}>
                    <CheckCircle size={13} /> Unban IP
                  </button>
                </div>
              </div>
            </div>
            <div className="card p-5">
              <div className="flex items-center gap-2 mb-3"><Shield size={15} className="text-[#00DFAB]" /><span className="font-semibold text-slate-700 text-sm">Fail2ban Status</span></div>
              <pre className="text-xs text-slate-600 bg-slate-50 rounded-lg p-3 font-mono leading-relaxed whitespace-pre-wrap max-h-48 overflow-y-auto">{f2bStatus || 'Click "Refresh" to load fail2ban status'}</pre>
              <button className="btn btn-secondary btn-sm mt-2" onClick={loadF2b}>Refresh</button>
            </div>
          </div>
        )}

        {/* ModSecurity */}
        {tab === 'modsec' && (
          <div className="space-y-4">
            <div className="card p-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                {modsecStatus?.enabled
                  ? <ShieldCheck size={20} className="text-[#00DFAB]" />
                  : <ShieldOff size={20} className="text-red-500" />}
                <div>
                  <div className="font-semibold text-slate-700 text-sm">
                    ModSecurity is {modsecLoading ? 'checking…' : modsecStatus?.enabled ? 'active' : 'not active'}
                  </div>
                  {modsecStatus?.rulesDir && <div className="text-xs text-slate-400 font-mono mt-0.5">{modsecStatus.rulesDir}</div>}
                </div>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={loadModsec} disabled={modsecLoading}>Refresh</button>
            </div>

            <div className="card">
              <div className="p-4 border-b border-slate-100 section-header">
                <span className="font-semibold text-slate-700 text-sm">{modsecRules.length} rule sets</span>
              </div>
              {modsecLoading
                ? <div className="flex justify-center py-8"><div style={{ width: 20, height: 20, border: '2px solid #e2e8f0', borderTopColor: '#00DFAB', borderRadius: '50%', animation: 'spin .7s linear infinite' }} /></div>
                : modsecRules.length === 0
                  ? <div className="text-center py-10 text-slate-400 text-sm">No ModSecurity rule files found.</div>
                  : (
                    <div className="table-wrapper">
                      <table>
                        <thead><tr><th>Rule Set</th><th>Path</th><th>Status</th><th /></tr></thead>
                        <tbody>
                          {modsecRules.map((r) => (
                            <tr key={r.name}>
                              <td><span className="text-sm font-medium text-slate-700">{r.name}</span></td>
                              <td><span className="text-xs font-mono text-slate-500">{r.path}</span></td>
                              <td><span className={`badge ${r.enabled ? 'badge-success' : 'badge-gray'}`}>{r.enabled ? 'Enabled' : 'Disabled'}</span></td>
                              <td>
                                <button
                                  className={`btn btn-sm ${r.enabled ? 'btn-danger' : 'btn-success'}`}
                                  disabled={togglingRule === r.name}
                                  onClick={() => toggleModsecRule(r)}
                                >
                                  {togglingRule === r.name ? <span className="spinner" /> : r.enabled ? 'Disable' : 'Enable'}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
            </div>
          </div>
        )}

        {/* SSH Hardening */}
        {tab === 'ssh' && (
          <div className="space-y-4">
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-start gap-2">
              <AlertTriangle size={15} className="text-amber-600 shrink-0 mt-0.5" />
              <p className="text-xs text-amber-700">
                Changes are syntax-checked with <code className="font-mono">sshd -t</code> before they take effect — an invalid change is rejected and the previous config is kept. Even so, disabling password authentication or changing the port can lock out access if no working SSH key or firewall rule is already in place. Double-check before saving.
              </p>
            </div>

            <div className="card p-5">
              {sshLoading || !sshConfig ? (
                <div className="flex justify-center py-12"><div className="spinner" /></div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="form-group">
                    <label>Permit Root Login</label>
                    <select className="input" value={sshForm.PermitRootLogin ?? ''} onChange={(e) => setSshForm({ ...sshForm, PermitRootLogin: e.target.value })}>
                      <option value="yes">yes</option>
                      <option value="no">no</option>
                      <option value="prohibit-password">prohibit-password (key only)</option>
                      <option value="forced-commands-only">forced-commands-only</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Password Authentication</label>
                    <select className="input" value={sshForm.PasswordAuthentication ?? ''} onChange={(e) => setSshForm({ ...sshForm, PasswordAuthentication: e.target.value })}>
                      <option value="yes">yes</option>
                      <option value="no">no (key-only login)</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Pubkey Authentication</label>
                    <select className="input" value={sshForm.PubkeyAuthentication ?? ''} onChange={(e) => setSshForm({ ...sshForm, PubkeyAuthentication: e.target.value })}>
                      <option value="yes">yes</option>
                      <option value="no">no</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>SSH Port</label>
                    <input className="input font-mono" value={sshForm.Port ?? ''} onChange={(e) => setSshForm({ ...sshForm, Port: e.target.value })} placeholder="22" />
                  </div>
                  <div className="form-group">
                    <label>Max Auth Tries</label>
                    <input className="input" value={sshForm.MaxAuthTries ?? ''} onChange={(e) => setSshForm({ ...sshForm, MaxAuthTries: e.target.value })} placeholder="6" />
                  </div>
                  <div className="form-group">
                    <label>Client Alive Interval (seconds)</label>
                    <input className="input" value={sshForm.ClientAliveInterval ?? ''} onChange={(e) => setSshForm({ ...sshForm, ClientAliveInterval: e.target.value })} placeholder="0" />
                  </div>
                  <div className="form-group">
                    <label>X11 Forwarding</label>
                    <select className="input" value={sshForm.X11Forwarding ?? ''} onChange={(e) => setSshForm({ ...sshForm, X11Forwarding: e.target.value })}>
                      <option value="yes">yes</option>
                      <option value="no">no</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Allow Users (space-separated, blank = all)</label>
                    <input className="input font-mono text-xs" value={sshForm.AllowUsers ?? ''} onChange={(e) => setSshForm({ ...sshForm, AllowUsers: e.target.value })} placeholder="root deploy" />
                  </div>
                </div>
              )}
              {!sshLoading && sshConfig && (
                <div className="mt-5 flex justify-end">
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={sshSaving || Object.keys(changedSshFields()).length === 0}
                    onClick={() => setShowSshConfirm(true)}
                  >
                    Save & Reload sshd
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Scans */}
        {tab === 'scans' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                { type: 'clamav', label: 'ClamAV Scan', desc: 'Scan all account home directories for malware', color: 'bg-red-50/50 border border-red-100', icon: '🦠' },
                { type: 'rkhunter', label: 'Rootkit Hunter', desc: 'Scan for rootkits and suspicious system files', color: 'bg-orange-50/50 border border-orange-100', icon: '🔍' },
                { type: 'aide', label: 'AIDE Check', desc: 'File integrity check against baseline database', color: 'bg-purple-50/50 border border-purple-100', icon: '🔒' },
              ].map(({ type, label, desc, color, icon }) => (
                <div key={type} className={`card p-5 ${color}`}>
                  <div className="text-2xl mb-2">{icon}</div>
                  <div className="font-semibold text-slate-700 text-sm">{label}</div>
                  <p className="text-xs text-slate-500 mt-1 mb-4">{desc}</p>
                  <button className="btn btn-primary btn-sm w-full justify-center" onClick={() => triggerScan(type as 'clamav' | 'rkhunter' | 'aide')}>Run Scan</button>
                </div>
              ))}
            </div>

            <div className="card">
              <div className="p-4 border-b border-slate-100 section-header">
                <span className="font-semibold text-slate-700 text-sm">Scan History</span>
                <button className="btn btn-secondary btn-sm" onClick={() => { setLoading(true); loadScans(); }}>Refresh</button>
              </div>
              {loading
                ? <div className="flex justify-center py-8"><div style={{ width: 20, height: 20, border: '2px solid #e2e8f0', borderTopColor: '#00DFAB', borderRadius: '50%', animation: 'spin .7s linear infinite' }} /></div>
                : scans.length === 0
                  ? <div className="text-center py-8 text-slate-400 text-sm">No scans yet</div>
                  : (
                    <div className="table-wrapper">
                      <table>
                        <thead><tr><th>Type</th><th>Status</th><th>Started</th><th>Completed</th><th /></tr></thead>
                        <tbody>
                          {scans.map((s) => (
                            <tr key={s.id}>
                              <td><span className="font-medium text-slate-700">{SCAN_LABEL[s.scan_type] ?? s.scan_type}</span></td>
                              <td><span className={`badge ${STATUS_BADGE[s.status] || 'badge-gray'}`}>{s.status.replace('_', ' ')}</span></td>
                              <td><span className="text-xs text-slate-400">{new Date(s.started_at).toLocaleString()}</span></td>
                              <td><span className="text-xs text-slate-400">{s.completed_at ? new Date(s.completed_at).toLocaleString() : '—'}</span></td>
                              <td>
                                {s.status !== 'running' && (
                                  <button className="btn btn-icon btn-secondary" onClick={() => viewScan(s.id)} title="View report">
                                    <Eye size={13} />
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
            </div>
          </div>
        )}
      </main>

      {/* Add Firewall Rule Modal */}
      <Modal open={showAddRule} onClose={() => setShowAddRule(false)} title="Add Firewall Rule"
        footer={<><button className="btn btn-secondary" onClick={() => setShowAddRule(false)}>Cancel</button><button className="btn btn-primary" onClick={addRule} disabled={saving}>{saving ? <span className="spinner" /> : 'Add Rule'}</button></>}>
        <div className="space-y-4">
          <div className="form-group"><label>Description</label><input className="input" placeholder="Block bad actor" value={ruleForm.description} onChange={(e) => setRuleForm({ ...ruleForm, description: e.target.value })} /></div>
          <div className="form-row">
            <div className="form-group"><label>Type</label>
              <select className="input" value={ruleForm.type} onChange={(e) => setRuleForm({ ...ruleForm, type: e.target.value })}>
                <option value="deny">Deny / Block</option><option value="allow">Allow</option>
              </select>
            </div>
            <div className="form-group"><label>Protocol</label>
              <select className="input" value={ruleForm.protocol} onChange={(e) => setRuleForm({ ...ruleForm, protocol: e.target.value })}>
                {['tcp', 'udp', 'icmp', 'all'].map((p) => <option key={p}>{p}</option>)}
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>Source IP (blank=any)</label><input className="input font-mono" placeholder="1.2.3.4 or 1.2.3.0/24" value={ruleForm.sourceIp} onChange={(e) => setRuleForm({ ...ruleForm, sourceIp: e.target.value })} /></div>
            <div className="form-group"><label>Port (all=any)</label><input className="input font-mono" placeholder="22 or all" value={ruleForm.port} onChange={(e) => setRuleForm({ ...ruleForm, port: e.target.value })} /></div>
          </div>
        </div>
      </Modal>

      {/* Scan Detail Modal */}
      <Modal
        open={!!selectedScan || scanDetailLoading}
        onClose={() => setSelectedScan(null)}
        title={selectedScan ? `${SCAN_LABEL[selectedScan.scan_type] ?? selectedScan.scan_type} — Report` : 'Loading report…'}
        size="lg"
        footer={<button className="btn btn-secondary" onClick={() => setSelectedScan(null)}>Close</button>}
      >
        {scanDetailLoading && (
          <div className="flex justify-center py-10">
            <div style={{ width: 24, height: 24, border: '2px solid #e2e8f0', borderTopColor: '#00DFAB', borderRadius: '50%', animation: 'spin .7s linear infinite' }} />
          </div>
        )}
        {selectedScan && (() => {
          const f = selectedScan.findings as ScanFindings;
          const duration = selectedScan.completed_at
            ? Math.round((new Date(selectedScan.completed_at).getTime() - new Date(selectedScan.started_at).getTime()) / 1000)
            : null;
          return (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-slate-50 rounded-lg p-3 text-center">
                  <div className="text-[10px] text-slate-400 uppercase tracking-wider mb-1">Status</div>
                  <span className={`badge ${STATUS_BADGE[selectedScan.status] || 'badge-gray'}`}>{selectedScan.status.replace('_', ' ')}</span>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 text-center">
                  <div className="text-[10px] text-slate-400 uppercase tracking-wider mb-1">Started</div>
                  <div className="text-xs font-medium text-slate-700">{new Date(selectedScan.started_at).toLocaleString()}</div>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 text-center">
                  <div className="text-[10px] text-slate-400 uppercase tracking-wider mb-1">Duration</div>
                  <div className="text-xs font-medium text-slate-700">{duration != null ? `${duration}s` : '—'}</div>
                </div>
              </div>

              {f.error && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                  <div className="flex items-center gap-2 text-red-700 font-semibold text-sm mb-1"><AlertTriangle size={14} /> Scan Error</div>
                  <p className="text-sm text-red-600 font-mono">{f.error}</p>
                </div>
              )}

              {f.threats !== undefined && (
                f.threats.length === 0
                  ? <div className="flex items-center gap-3 bg-green-50 border border-green-200 rounded-lg p-4 text-green-700 text-sm font-medium"><CheckCircle size={16} /> No threats found — all files are clean.</div>
                  : (
                    <div>
                      <div className="flex items-center gap-2 text-red-600 font-semibold text-sm mb-2">
                        <AlertTriangle size={14} /> {f.threats.length} threat{f.threats.length !== 1 ? 's' : ''} found
                      </div>
                      <div className="bg-red-50 border border-red-200 rounded-lg p-3 space-y-1 max-h-64 overflow-y-auto">
                        {f.threats.map((t, i) => <div key={i} className="font-mono text-xs text-red-700">{t}</div>)}
                      </div>
                    </div>
                  )
              )}

              {f.report !== undefined && (
                <div>
                  <div className="text-xs font-semibold mb-2">
                    {f.report.includes('Warning')
                      ? <span className="text-orange-600 flex items-center gap-1"><AlertTriangle size={12} /> Warnings detected — review the report below</span>
                      : <span className="text-green-600 flex items-center gap-1"><CheckCircle size={12} /> No warnings found</span>}
                  </div>
                  <pre className="bg-slate-900 text-slate-100 rounded-lg p-4 text-xs font-mono leading-relaxed overflow-auto max-h-96 whitespace-pre-wrap">
                    {f.report.split('\n').map((line, i) => (
                      <span key={i} className={
                        line.includes('Warning') || line.includes('[ Warning ]') ? 'text-orange-300' :
                          line.includes('[ OK ]') ? 'text-green-400' :
                            line.includes('[ Skipped ]') || line.includes('[ Not found ]') ? 'text-slate-500' : ''
                      }>{line}{'\n'}</span>
                    ))}
                  </pre>
                </div>
              )}

              {f.output !== undefined && (
                <div>
                  <div className="text-xs font-semibold mb-2">
                    {f.output.includes('changed') || f.output.includes('added') || f.output.includes('removed')
                      ? <span className="text-orange-600 flex items-center gap-1"><AlertTriangle size={12} /> File changes detected</span>
                      : <span className="text-green-600 flex items-center gap-1"><CheckCircle size={12} /> No file changes detected</span>}
                  </div>
                  <pre className="bg-slate-900 text-slate-100 rounded-lg p-4 text-xs font-mono leading-relaxed overflow-auto max-h-96 whitespace-pre-wrap">
                    {f.output || '(no output)'}
                  </pre>
                </div>
              )}
            </div>
          );
        })()}
      </Modal>

      <ConfirmDialog
        open={!!deletingRule}
        onClose={() => setDeletingRule(null)}
        onConfirm={handleDeleteRule}
        title="Delete Firewall Rule"
        message="Are you sure you want to delete this firewall rule?"
        confirmLabel="Delete"
        loading={delLoading}
        variant="danger"
      />

      <ConfirmDialog
        open={showSshConfirm}
        onClose={() => setShowSshConfirm(false)}
        onConfirm={saveSshConfig}
        title="Apply SSH Config Changes"
        message={`This will update: ${Object.entries(changedSshFields()).map(([k, v]) => `${k}=${v}`).join(', ')}. The config is syntax-checked before applying — an invalid change is rejected automatically. Continue?`}
        confirmLabel="Apply"
        loading={sshSaving}
        variant="danger"
      />
    </>
  );
}
