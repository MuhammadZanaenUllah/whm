'use client';
import { useEffect, useRef, useState } from 'react';
import Header from '@/components/layout/Header';
import api, { getErrorMessage } from '@/lib/api';
import toast from 'react-hot-toast';
import { Activity, RefreshCw, Play, Square, RotateCcw, Trash2, Mail, Cpu, FileText, Layers, BarChart3 } from 'lucide-react';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import {
  AreaChart, Area, LineChart, Line,
  XAxis, YAxis, Tooltip, ResponsiveContainer,
} from 'recharts';

interface Service { name: string; status: string; pid: number | null; }
interface Process { pid: number; ppid: number; user: string; cpu: number; memPercent: number; cmd: string; }
interface Metrics {
  cpuPercent: number; memUsedMb: number; memTotalMb: number; diskPercent: number;
  load1m: number; load5m: number; netInKbs: number; netOutKbs: number;
}
interface HistoryPoint { t: number; cpu: number; mem: number; disk: number; netIn: number; netOut: number; }
interface MailMsg { queueId: string; size: number; sender: string; recipient: string; status: string; }

function MetricBar({ label, value, unit = '%', max = 100, color }: { label: string; value: number; unit?: string; max?: number; color: string }) {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div className="mb-3">
      <div className="flex justify-between text-xs text-slate-500 mb-1">
        <span>{label}</span>
        <span className="font-semibold">{unit === '%' ? `${value.toFixed(1)}%` : `${value.toFixed(1)} ${unit}`}</span>
      </div>
      <div className="metric-bar"><div className="metric-bar-fill" style={{ width: `${pct}%`, background: pct > 90 ? '#ef4444' : pct > 70 ? '#f59e0b' : color }} /></div>
    </div>
  );
}

function MiniAreaChart({ data, dataKey, color, label, unit = '%', gradientId }: {
  data: HistoryPoint[]; dataKey: keyof HistoryPoint; color: string;
  label: string; unit?: string; gradientId: string;
}) {
  return (
    <div>
      <div className="text-[11px] font-semibold text-slate-500 mb-1">{label}</div>
      <ResponsiveContainer width="100%" height={75}>
        <AreaChart data={data} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.25} />
              <stop offset="95%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area type="monotone" dataKey={dataKey as string} stroke={color} strokeWidth={1.5}
            fill={`url(#${gradientId})`} dot={false} isAnimationActive={false} />
          <YAxis domain={[0, unit === '%' ? 100 : 'auto']} hide />
          <XAxis dataKey="t" hide />
          <Tooltip
            contentStyle={{ fontSize: 11, padding: '4px 8px', borderRadius: 6, border: '1px solid #e2e8f0' }}
            formatter={(v) => [`${Number(v).toFixed(1)}${unit}`, label]}
            labelFormatter={() => ''}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function NetChart({ data }: { data: HistoryPoint[] }) {
  return (
    <div>
      <div className="text-[11px] font-semibold text-slate-500 mb-1">Network KB/s</div>
      <ResponsiveContainer width="100%" height={75}>
        <LineChart data={data} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
          <Line type="monotone" dataKey="netIn" stroke="#10b981" strokeWidth={1.5} dot={false} isAnimationActive={false} name="In" />
          <Line type="monotone" dataKey="netOut" stroke="#f59e0b" strokeWidth={1.5} dot={false} isAnimationActive={false} name="Out" />
          <YAxis domain={[0, 'auto']} hide />
          <XAxis dataKey="t" hide />
          <Tooltip
            contentStyle={{ fontSize: 11, padding: '4px 8px', borderRadius: 6, border: '1px solid #e2e8f0' }}
            formatter={(v, name) => [`${Number(v).toFixed(1)} KB/s`, name === 'netIn' ? 'In' : 'Out']}
            labelFormatter={() => ''}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function MonitorPage() {
  const [tab, setTab] = useState<'metrics' | 'services' | 'processes' | 'logs' | 'mailqueue'>('metrics');
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [processes, setProcesses] = useState<Process[]>([]);
  const [logLines, setLogLines] = useState<string[]>([]);
  const [mailQueue, setMailQueue] = useState<MailMsg[]>([]);
  const [logService, setLogService] = useState('apache2');
  const [sseOn, setSseOn] = useState(false);
  const [killingPid, setKillingPid] = useState<number | null>(null);
  const [killLoading, setKillLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const loadServices = () => api.get('/wshm/services').then((r) => setServices(r.data.data || [])).catch(() => { });
  const loadProcesses = () => api.get('/wshm/processes').then((r) => setProcesses(r.data.data || [])).catch(() => { });
  const loadMailQueue = () => api.get('/wshm/mailqueue').then((r) => setMailQueue(r.data.data || [])).catch(() => { });
  const loadLogs = () => api.get(`/wshm/logs?service=${logService}&lines=200`).then((r) => setLogLines(r.data.data || [])).catch(() => { });

  useEffect(() => {
    let active = true;
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    (async () => {
      const token = typeof window !== 'undefined' ? localStorage.getItem('wshm_token') : '';
      try {
        const res = await fetch('/api/wshm/monitor/stream', {
          headers: { Authorization: `Bearer ${token}` },
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) { setSseOn(false); return; }
        setSseOn(true);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        while (active) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const parts = buf.split('\n\n');
          buf = parts.pop() ?? '';
          for (const chunk of parts) {
            let event = 'message', data = '';
            for (const line of chunk.split('\n')) {
              if (line.startsWith('event: ')) event = line.slice(7).trim();
              else if (line.startsWith('data: ')) data = line.slice(6).trim();
            }
            if (!data) continue;
            try {
              const parsed = JSON.parse(data);
              if (event === 'metrics') {
                setMetrics(parsed);
                const pt: HistoryPoint = {
                  t: Date.now(),
                  cpu: parsed.cpuPercent ?? 0,
                  mem: parsed.memTotalMb > 0 ? Math.round((parsed.memUsedMb / parsed.memTotalMb) * 100) : 0,
                  disk: parsed.diskPercent ?? 0,
                  netIn: parsed.netInKbs ?? 0,
                  netOut: parsed.netOutKbs ?? 0,
                };
                setHistory((prev) => [...prev.slice(-59), pt]);
              }
            } catch { }
          }
        }
      } catch {
        if (active) setSseOn(false);
      }
    })();

    loadServices();
    return () => { active = false; ctrl.abort(); };
  }, []);

  useEffect(() => {
    if (tab === 'processes') loadProcesses();
    if (tab === 'mailqueue') loadMailQueue();
    if (tab === 'logs') loadLogs();
  }, [tab, logService]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [logLines]);

  const restartService = async (name: string) => {
    try { await api.post(`/wshm/services/${name}/restart`); toast.success(`${name} restarted`); loadServices(); }
    catch (err) { toast.error(getErrorMessage(err)); }
  };

  const handleKillProcess = async () => {
    if (!killingPid || killLoading) return;
    setKillLoading(true);
    try {
      await api.delete(`/wshm/processes/${killingPid}`);
      toast.success('Process killed');
      setKillingPid(null);
      loadProcesses();
    }
    catch (err) { toast.error(getErrorMessage(err)); }
    finally { setKillLoading(false); }
  };

  const deleteMailMsg = async (queueId: string) => {
    try { await api.delete(`/wshm/mailqueue/${queueId}`); toast.success('Message deleted'); loadMailQueue(); }
    catch (err) { toast.error(getErrorMessage(err)); }
  };

  const flushMailQueue = async () => {
    try { await api.post('/wshm/mailqueue/flush'); toast.success('Mail queue flushed'); }
    catch (err) { toast.error(getErrorMessage(err)); }
  };

  const SERVICES_LIST = ['apache2', 'nginx', 'mysql', 'redis-server', 'postfix', 'dovecot', 'vsftpd', 'fail2ban', 'php8.2-fpm', 'php8.3-fpm'];

  return (
    <>
      <Header title="Live Monitor" subtitle="Real-time server metrics, services and logs"
        actions={
          <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium ${sseOn ? 'bg-green-50 text-green-600' : 'bg-slate-100 text-slate-400'}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${sseOn ? 'bg-green-500 animate-pulse' : 'bg-slate-400'}`} />
            {sseOn ? 'Live' : 'Connecting…'}
          </div>
        }
      />
      <main className="p-6 flex-1">
        <div className="flex flex-wrap gap-1 bg-slate-200/50 p-1 rounded-xl max-w-max border border-slate-200/30 backdrop-blur-sm mb-6 shadow-sm">
          {(['metrics', 'services', 'processes', 'logs', 'mailqueue'] as const).map((t) => {
            const active = tab === t;
            const label = t === 'metrics' ? 'Metrics' : t === 'services' ? 'Services' : t === 'processes' ? 'Processes' : t === 'logs' ? 'Logs' : 'Mail Queue';
            const Icon = t === 'metrics' ? BarChart3 : t === 'services' ? Cpu : t === 'processes' ? Layers : t === 'logs' ? FileText : Mail;
            return (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`flex items-center gap-2 text-xs px-4 py-2.5 rounded-lg border transition-all duration-200 cursor-pointer outline-none ${
                  active
                    ? 'bg-white border-slate-200/40 text-[#1d1d1d] font-bold shadow-sm'
                    : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-white/40 font-semibold'
                }`}
              >
                <Icon size={14} className={active ? 'text-[#00DFAB]' : 'text-slate-400'} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Metrics */}
        {tab === 'metrics' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Current snapshot */}
            <div className="card p-5">
              <div className="flex items-center gap-2 mb-4">
                <Activity size={15} className="text-[#00DFAB]" />
                <span className="font-semibold text-slate-700 text-sm">Current Snapshot</span>
              </div>
              {metrics ? (
                <>
                  <MetricBar label="CPU Usage" value={metrics.cpuPercent} color="#00DFAB" />
                  <MetricBar label="Memory" value={metrics.memUsedMb} unit={`/ ${metrics.memTotalMb} MB`} max={metrics.memTotalMb} color="#8b5cf6" />
                  <MetricBar label="Disk" value={metrics.diskPercent} color="#f59e0b" />
                  <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-4 gap-2">
                    {[
                      ['Load 1m', metrics.load1m.toFixed(2)],
                      ['Load 5m', metrics.load5m.toFixed(2)],
                      ['Net In', `${metrics.netInKbs.toFixed(0)} KB/s`],
                      ['Net Out', `${metrics.netOutKbs.toFixed(0)} KB/s`],
                    ].map(([l, v]) => (
                      <div key={l} className="text-center bg-slate-50 rounded-lg p-2">
                        <div className="text-xs font-bold text-slate-700">{v}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{l}</div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="flex justify-center py-8">
                  <span className="text-slate-400 text-sm">Waiting for SSE stream…</span>
                </div>
              )}
            </div>

            {/* History charts */}
            <div className="card p-5">
              <div className="flex items-center justify-between mb-4">
                <span className="font-semibold text-slate-700 text-sm">History — last {history.length} points</span>
                <span className="text-[10px] text-slate-400">updates every 2s</span>
              </div>
              {history.length < 2 ? (
                <div className="flex items-center justify-center py-10 text-slate-400 text-sm">
                  {sseOn ? 'Collecting data…' : 'Waiting for stream…'}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-x-5 gap-y-4">
                  <MiniAreaChart data={history} dataKey="cpu" color="#00DFAB" label="CPU %" unit="%" gradientId="g_cpu" />
                  <MiniAreaChart data={history} dataKey="mem" color="#8b5cf6" label="Memory %" unit="%" gradientId="g_mem" />
                  <MiniAreaChart data={history} dataKey="disk" color="#f59e0b" label="Disk %" unit="%" gradientId="g_disk" />
                  <NetChart data={history} />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Services */}
        {tab === 'services' && (
          <div className="card">
            <div className="p-4 border-b border-slate-100 section-header">
              <span className="font-semibold text-slate-700 text-sm">{services.length} managed services</span>
              <button className="btn btn-secondary btn-sm" onClick={loadServices}><RefreshCw size={13} /> Refresh</button>
            </div>
            <div className="table-wrapper">
              <table>
                <thead><tr><th>Service</th><th>Status</th><th>PID</th><th>Actions</th></tr></thead>
                <tbody>
                  {(services.length ? services : SERVICES_LIST.map((n) => ({ name: n, status: 'unknown', pid: null }))).map((s) => (
                    <tr key={s.name}>
                      <td><span className="font-mono text-sm font-medium text-slate-700">{s.name}</span></td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          <span className={`w-1.5 h-1.5 rounded-full ${s.status === 'active' ? 'bg-green-500' : s.status === 'unknown' ? 'bg-slate-300' : 'bg-red-500'}`} />
                          <span className={`badge ${s.status === 'active' ? 'badge-success' : s.status === 'unknown' ? 'badge-gray' : 'badge-danger'}`}>{s.status}</span>
                        </div>
                      </td>
                      <td><span className="text-xs font-mono text-slate-400">{s.pid || '—'}</span></td>
                      <td>
                        <div className="flex gap-1">
                          <button className="btn btn-sm btn-success" onClick={() => restartService(s.name)}><RotateCcw size={11} /> Restart</button>
                          <button className="btn btn-sm btn-secondary" onClick={() => api.post(`/wshm/services/${s.name}/stop`).then(() => { toast.success('Stopped'); loadServices(); })}><Square size={11} /> Stop</button>
                          <button className="btn btn-sm btn-secondary" onClick={() => api.post(`/wshm/services/${s.name}/start`).then(() => { toast.success('Started'); loadServices(); })}><Play size={11} /> Start</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Processes */}
        {tab === 'processes' && (
          <div className="card">
            <div className="p-4 border-b border-slate-100 section-header">
              <span className="font-semibold text-slate-700 text-sm">{processes.length} processes (sorted by CPU)</span>
              <button className="btn btn-secondary btn-sm" onClick={loadProcesses}><RefreshCw size={13} /> Refresh</button>
            </div>
            <div className="table-wrapper">
              <table>
                <thead><tr><th>PID</th><th>User</th><th>CPU%</th><th>Mem%</th><th>Command</th><th></th></tr></thead>
                <tbody>
                  {processes.map((p) => (
                    <tr key={p.pid}>
                      <td><span className="font-mono text-xs text-slate-500">{p.pid}</span></td>
                      <td><span className="text-xs text-slate-600">{p.user}</span></td>
                      <td><span className={`text-xs font-semibold ${p.cpu > 50 ? 'text-red-500' : p.cpu > 20 ? 'text-amber-500' : 'text-slate-600'}`}>{p.cpu?.toFixed(1)}%</span></td>
                      <td><span className="text-xs text-slate-500">{p.memPercent?.toFixed(1)}%</span></td>
                      <td><span className="text-xs font-mono text-slate-600 truncate-cell">{p.cmd}</span></td>
                      <td><button className="btn btn-icon btn-danger" onClick={() => setKillingPid(p.pid)} title="Kill"><Trash2 size={12} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Logs */}
        {tab === 'logs' && (
          <div className="card">
            <div className="p-4 border-b border-slate-100 flex items-center gap-3">
              <span className="font-semibold text-slate-700 text-sm">Log Viewer</span>
              <select className="input input-sm w-auto" value={logService} onChange={(e) => setLogService(e.target.value)}>
                {['apache2', 'nginx', 'mysql', 'postfix', 'fail2ban', 'syslog', 'auth'].map((s) => <option key={s}>{s}</option>)}
              </select>
              <button className="btn btn-secondary btn-sm" onClick={loadLogs}><RefreshCw size={13} /></button>
            </div>
            <div ref={logRef} className="bg-[#0c101d] text-slate-300 font-mono text-xs p-5 overflow-y-auto rounded-b-2xl border-t border-slate-800/80 leading-relaxed select-text shadow-inner" style={{ height: 480 }}>
              {logLines.length === 0 ? (
                <div className="text-slate-500 flex items-center justify-center h-full">No log lines — click Refresh or select a service.</div>
              ) : (
                logLines.map((line, i) => {
                  let colorClass = 'text-slate-300';
                  if (line.toLowerCase().includes('error') || line.toLowerCase().includes('failed') || line.toLowerCase().includes('severe')) {
                    colorClass = 'text-rose-400 font-medium';
                  } else if (line.toLowerCase().includes('warn') || line.toLowerCase().includes('warning')) {
                    colorClass = 'text-amber-400 font-semibold';
                  } else if (line.toLowerCase().includes('info')) {
                    colorClass = 'text-emerald-400/90';
                  }

                  // Split timestamp if formatted as ISO (e.g., 2026-06-08T03:40:07)
                  const match = line.match(/^(\S+)\s+(.+)$/);
                  if (match) {
                    const timestamp = match[1];
                    const rest = match[2];
                    return (
                      <div key={i} className={`py-0.5 border-b border-slate-950/20 ${colorClass}`}>
                        <span className="text-slate-500 select-none mr-3 font-semibold">{timestamp}</span>
                        <span>{rest}</span>
                      </div>
                    );
                  }

                  return (
                    <div key={i} className={`py-0.5 border-b border-slate-950/20 ${colorClass}`}>
                      {line}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Mail Queue */}
        {tab === 'mailqueue' && (
          <div className="card">
            <div className="p-4 border-b border-slate-100 section-header">
              <div className="flex items-center gap-2"><Mail size={14} className="text-[#00DFAB]" /><span className="font-semibold text-slate-700 text-sm">{mailQueue.length} messages in queue</span></div>
              <div className="flex gap-2">
                <button className="btn btn-secondary btn-sm" onClick={loadMailQueue}><RefreshCw size={13} /></button>
                <button className="btn btn-warning btn-sm" onClick={flushMailQueue}><Mail size={13} /> Flush All</button>
              </div>
            </div>
            {mailQueue.length === 0 ? <div className="text-center py-10 text-slate-400 text-sm">📬 Mail queue is empty</div>
              : (
                <div className="table-wrapper">
                  <table>
                    <thead><tr><th>Queue ID</th><th>Sender</th><th>Recipient</th><th>Size</th><th>Status</th><th></th></tr></thead>
                    <tbody>
                      {mailQueue.map((m) => (
                        <tr key={m.queueId}>
                          <td><span className="font-mono text-xs text-slate-500">{m.queueId}</span></td>
                          <td><span className="text-xs text-slate-600">{m.sender}</span></td>
                          <td><span className="text-xs text-slate-500">{m.recipient}</span></td>
                          <td><span className="text-xs text-slate-400">{(m.size / 1024).toFixed(1)} KB</span></td>
                          <td><span className="badge badge-warning capitalize">{m.status}</span></td>
                          <td><button className="btn btn-icon btn-danger" onClick={() => deleteMailMsg(m.queueId)}><Trash2 size={12} /></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
          </div>
        )}
      </main>

      <ConfirmDialog
        open={killingPid !== null}
        onClose={() => setKillingPid(null)}
        onConfirm={handleKillProcess}
        title="Kill Process"
        message={`Are you sure you want to kill process with PID ${killingPid}?`}
        confirmLabel="Kill Process"
        loading={killLoading}
        variant="danger"
      />
    </>
  );
}
