'use client';
import { useEffect, useRef, useState } from 'react';
import Header from '@/components/layout/Header';
import api from '@/lib/api';
import { getSSEUrl } from '@/lib/api';
import {
  Cpu, MemoryStick, HardDrive, Wifi, Users, Package,
  CheckCircle, XCircle, MinusCircle, Download, RefreshCw, TrendingUp, Activity, ArrowUpRight
} from 'lucide-react';
import Link from 'next/link';

interface Metrics { cpuPercent: number; memUsedMb: number; memTotalMb: number; memPercent: number; diskUsedGb: number; diskTotalGb: number; diskPercent: number; load1m: number; load5m: number; netInKbs: number; netOutKbs: number; }
interface Service { name: string; status: string; pid: number | null; }
interface AccountStats { total: number; active: number; suspended: number; provisioning: number; }

function MetricCard({ label, value, sub, percent, color, icon }: { label: string; value: string; sub?: string; percent?: number; color: string; icon: React.ReactNode }) {
  return (
    <div className="stat-card">
      <div className="flex items-start justify-between mb-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${color}`}>{icon}</div>
        {percent !== undefined && (
          <span className={`text-xs font-bold ${percent > 90 ? 'text-red-500' : percent > 70 ? 'text-amber-500' : 'text-slate-400'}`}>{percent.toFixed(1)}%</span>
        )}
      </div>
      <div className="text-2xl font-bold text-slate-800">{value}</div>
      <div className="text-xs text-slate-500 mt-0.5">{label}</div>
      {sub && <div className="text-[11px] text-slate-400 mt-1">{sub}</div>}
      {percent !== undefined && (
        <div className="metric-bar mt-3">
          <div className="metric-bar-fill" style={{ width: `${Math.min(percent, 100)}%`, background: percent > 90 ? '#ef4444' : percent > 70 ? '#f59e0b' : '#4669fa' }} />
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [accountStats, setAccountStats] = useState<AccountStats | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [packageCount, setPackageCount] = useState(0);
  const [installingService, setInstallingService] = useState('');
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    // Load static data
    api.get('/wshm/accounts?perPage=1').then((r) => {
      const total = r.data.meta?.total || 0;
      setAccountStats({ total, active: total, suspended: 0, provisioning: 0 });
    }).catch(() => {});
    api.get('/wshm/packages').then((r) => setPackageCount(r.data.data?.length || 0)).catch(() => {});
    api.get('/wshm/services').then((r) => setServices(r.data.data || [])).catch(() => {});
    api.get('/wshm/monitor/snapshot').then((r) => setMetrics(r.data.data)).catch(() => {});

    // SSE stream
    const url = getSSEUrl('/wshm/monitor/stream');
    const es = new EventSource(url);
    esRef.current = es;
    es.addEventListener('metrics', (e) => { try { setMetrics(JSON.parse(e.data)); setSseConnected(true); } catch {} });
    es.onerror = () => setSseConnected(false);
    return () => es.close();
  }, []);

  const activeServices = services.filter((s) => s.status === 'active');
  const downServices = services.filter((s) => s.status === 'inactive');

  const installService = async (name: string) => {
    setInstallingService(name);
    try {
      await api.post('/wshm/services/install', { service: name });
      const r = await api.get('/wshm/services');
      setServices(r.data.data || []);
    } catch {
      // silently ignore — user can check the services page
    } finally {
      setInstallingService('');
    }
  };

  return (
    <>
      <Header title="Server Dashboard"
        subtitle="Live server metrics and system overview"
        actions={
          <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium ${sseConnected ? 'bg-green-50 text-green-600' : 'bg-slate-100 text-slate-400'}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${sseConnected ? 'bg-green-500 animate-pulse' : 'bg-slate-300'}`} />
            {sseConnected ? 'Live' : 'Connecting…'}
          </div>
        }
      />
      <main className="p-6 flex-1 space-y-5">
        {/* Metric cards */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <MetricCard label="CPU Usage" value={metrics ? `${metrics.cpuPercent.toFixed(1)}%` : '—'} percent={metrics?.cpuPercent} sub={`Load: ${metrics?.load1m.toFixed(2) ?? '—'}`} color="bg-blue-50" icon={<Cpu size={18} className="text-blue-500" />} />
          <MetricCard label="Memory" value={metrics ? `${metrics.memUsedMb.toLocaleString()} MB` : '—'} percent={metrics?.memPercent} sub={`of ${metrics ? (metrics.memTotalMb / 1024).toFixed(0) : '—'} GB`} color="bg-purple-50" icon={<MemoryStick size={18} className="text-purple-500" />} />
          <MetricCard label="Disk Usage" value={metrics ? `${metrics.diskUsedGb} GB` : '—'} percent={metrics?.diskPercent} sub={`of ${metrics?.diskTotalGb ?? '—'} GB`} color="bg-orange-50" icon={<HardDrive size={18} className="text-orange-500" />} />
          <MetricCard label="Network" value={metrics ? `↓${metrics.netInKbs.toFixed(0)} KB/s` : '—'} sub={metrics ? `↑${metrics.netOutKbs.toFixed(0)} KB/s out` : undefined} color="bg-cyan-50" icon={<Wifi size={18} className="text-cyan-500" />} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Services */}
          <div className="card p-5 lg:col-span-2">
            <div className="section-header mb-4">
              <div className="flex items-center gap-2">
                <Activity size={15} className="text-[#4669fa]" />
                <span className="font-semibold text-slate-700 text-sm">Service Status</span>
                <span className="badge badge-success text-[10px]">{activeServices.length} online</span>
                {downServices.length > 0 && <span className="badge badge-danger text-[10px]">{downServices.length} down</span>}
              </div>
              <Link href="/monitor" className="text-xs text-[#4669fa] hover:underline flex items-center gap-1"><ArrowUpRight size={12} />Monitor</Link>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {services.length === 0 ? (
                <div className="col-span-2 text-center py-4"><button className="btn btn-secondary btn-sm" onClick={() => api.get('/wshm/services').then((r) => setServices(r.data.data || []))}><RefreshCw size={12} /> Refresh Services</button></div>
              ) : (
                services.map((s) => (
                  <div key={s.name} className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs ${s.status === 'active' ? 'border-green-100 bg-green-50/50' : s.status === 'not_installed' ? 'border-slate-100 bg-slate-50/50' : 'border-red-100 bg-red-50/50'}`}>
                    {s.status === 'active' ? <CheckCircle size={13} className="text-green-500 shrink-0" /> : s.status === 'not_installed' ? <MinusCircle size={13} className="text-slate-300 shrink-0" /> : <XCircle size={13} className="text-red-500 shrink-0" />}
                    <span className={`font-medium truncate ${s.status === 'not_installed' ? 'text-slate-400' : 'text-slate-700'}`}>{s.name}</span>
                    {s.pid ? (
                      <span className="text-slate-400 ml-auto shrink-0">PID {s.pid}</span>
                    ) : s.status === 'not_installed' ? (
                      <button
                        onClick={() => installService(s.name)}
                        disabled={!!installingService}
                        className="ml-auto shrink-0 flex items-center gap-1 text-[10px] text-blue-400 hover:text-blue-600 disabled:opacity-40"
                      >
                        {installingService === s.name ? <RefreshCw size={10} className="animate-spin" /> : <Download size={10} />}
                        Install
                      </button>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Account overview */}
          <div className="card p-5">
            <div className="flex items-center gap-2 mb-4">
              <Users size={15} className="text-[#4669fa]" />
              <span className="font-semibold text-slate-700 text-sm">Account Overview</span>
            </div>
            <div className="space-y-3">
              <StatRow icon={<Users size={13} className="text-blue-400" />} label="Total Accounts" value={accountStats?.total ?? '—'} href="/accounts" />
              <StatRow icon={<CheckCircle size={13} className="text-green-400" />} label="Active" value={accountStats?.active ?? '—'} />
              <StatRow icon={<Package size={13} className="text-purple-400" />} label="Packages" value={packageCount} href="/packages" />
              <StatRow icon={<TrendingUp size={13} className="text-orange-400" />} label="Load (1m/5m)" value={metrics ? `${metrics.load1m.toFixed(2)} / ${metrics.load5m.toFixed(2)}` : '—'} />
            </div>
            <div className="mt-4 pt-4 border-t border-slate-50 space-y-2">
              <Link href="/accounts" className="btn btn-primary btn-sm w-full justify-center"><Users size={12} /> Manage Accounts</Link>
              <Link href="/monitor" className="btn btn-secondary btn-sm w-full justify-center"><Activity size={12} /> Open Live Monitor</Link>
            </div>
          </div>
        </div>

        {/* Quick actions */}
        <div className="card p-5">
          <div className="font-semibold text-slate-700 text-sm mb-3">Quick Actions</div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
            {[
              { href: '/accounts', label: 'New Account', icon: <Users size={18} /> },
              { href: '/packages', label: 'Packages', icon: <Package size={18} /> },
              { href: '/security', label: 'Firewall', icon: <svg viewBox="0 0 24 24" width={18} fill="none" stroke="currentColor" strokeWidth={2}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg> },
              { href: '/backups', label: 'Backups', icon: <HardDrive size={18} /> },
              { href: '/dns', label: 'DNS Zones', icon: <svg viewBox="0 0 24 24" width={18} fill="none" stroke="currentColor" strokeWidth={2}><circle cx={12} cy={12} r={10}/><line x1={2} y1={12} x2={22} y2={12}/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg> },
              { href: '/terminal', label: 'Terminal', icon: <svg viewBox="0 0 24 24" width={18} fill="none" stroke="currentColor" strokeWidth={2}><polyline points="4 17 10 11 4 5"/><line x1={12} y1={19} x2={20} y2={19}/></svg> },
            ].map((a) => (
              <Link key={a.href} href={a.href}
                className="flex flex-col items-center gap-2 p-3 rounded-xl border border-slate-100 hover:border-[#4669fa]/30 hover:bg-blue-50/50 transition-all text-slate-500 hover:text-[#4669fa]">
                {a.icon}
                <span className="text-[11px] font-medium text-center">{a.label}</span>
              </Link>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}

function StatRow({ icon, label, value, href }: { icon: React.ReactNode; label: string; value: string | number; href?: string }) {
  const content = (
    <div className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0">
      <div className="flex items-center gap-2 text-xs text-slate-500">{icon}{label}</div>
      <span className="text-xs font-semibold text-slate-700">{value}</span>
    </div>
  );
  return href ? <Link href={href} className="block hover:bg-slate-50 rounded -mx-1 px-1 transition-colors">{content}</Link> : content;
}
