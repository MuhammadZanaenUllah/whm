'use client';
import { Fragment, useEffect, useState, useCallback } from 'react';
import Header from '@/components/layout/Header';
import api, { getErrorMessage } from '@/lib/api';
import toast from 'react-hot-toast';
import {
  Globe, Trash2, RefreshCw, Plus, X,
  ChevronDown, ChevronRight, Loader, Search, Shield, ShieldOff,
} from 'lucide-react';
import ConfirmDialog from '@/components/ui/ConfirmDialog';

// ─── Types ───────────────────────────────────────────────────────────────────

interface Zone {
  id: string; zone_name: string; backend: string;
  dnssec_enabled: boolean; serial: number; username: string | null;
}
interface ZoneRecord { name: string; ttl: number; type: string; content: string; }

// ─── Constants ───────────────────────────────────────────────────────────────

const RECORD_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'CAA', 'SRV', 'PTR'];

const TYPE_COLORS: Record<string, string> = {
  A:     'bg-blue-100 text-blue-700',
  AAAA:  'bg-indigo-100 text-indigo-700',
  CNAME: 'bg-purple-100 text-purple-700',
  MX:    'bg-orange-100 text-orange-700',
  TXT:   'bg-slate-100 text-slate-600',
  NS:    'bg-green-100 text-green-700',
  CAA:   'bg-red-100 text-red-700',
  SRV:   'bg-teal-100 text-teal-700',
  PTR:   'bg-yellow-100 text-yellow-700',
};

const BLANK_RECORD = { name: '@', type: 'A', ttl: '300', content: '', priority: '10' };

// Derived once from NEXT_PUBLIC_API_URL so new zones default to this server's real IP
// without the value being hardcoded here (it only lives in .env.local).
const SERVER_HOST = (() => {
  try { return new URL(process.env.NEXT_PUBLIC_API_URL || 'https://localhost:2087').hostname; }
  catch { return 'localhost'; }
})();

// ─── Page ────────────────────────────────────────────────────────────────────

export default function DNSPage() {
  const [zones, setZones]                 = useState<Zone[]>([]);
  const [loading, setLoading]             = useState(true);
  const [search, setSearch]               = useState('');
  const [expandedZone, setExpandedZone]   = useState<string | null>(null);
  const [records, setRecords]             = useState<Record<string, ZoneRecord[]>>({});
  const [recsLoading, setRecsLoading]     = useState<Record<string, boolean>>({});
  const [showAdd, setShowAdd]             = useState(false);
  const [addForm, setAddForm]             = useState({ zone: '', ip: SERVER_HOST });
  const [adding, setAdding]               = useState(false);
  const [addRecord, setAddRecord]         = useState(BLANK_RECORD);
  const [addingRecord, setAddingRecord]   = useState(false);
  const [deletingZone, setDeletingZone]   = useState<string | null>(null);
  const [delZoneLoading, setDelZoneLoading] = useState(false);
  const [deletingRecord, setDeletingRecord] = useState<{ zone: string; name: string; type: string } | null>(null);
  const [delRecordLoading, setDelRecordLoading] = useState(false);
  const [dnssecLoading, setDnssecLoading] = useState('');

  // ─── Loaders ─────────────────────────────────────────────────────

  const loadZones = useCallback(() => {
    setLoading(true);
    api.get('/wshm/dns/zones')
      .then((r) => setZones(r.data.data ?? []))
      .catch(() => toast.error('Failed to load DNS zones'))
      .finally(() => setLoading(false));
  }, []);

  const loadRecords = useCallback(async (zone: string) => {
    setRecsLoading((p) => ({ ...p, [zone]: true }));
    try {
      const r = await api.get(`/wshm/dns/zones/${zone}/records`);
      setRecords((p) => ({ ...p, [zone]: r.data.data ?? [] }));
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setRecsLoading((p) => ({ ...p, [zone]: false })); }
  }, []);

  useEffect(() => { loadZones(); }, [loadZones]);

  // ─── Actions ─────────────────────────────────────────────────────

  const toggleExpand = async (zone: string) => {
    if (expandedZone === zone) { setExpandedZone(null); return; }
    setExpandedZone(zone);
    if (!records[zone]) await loadRecords(zone);
  };

  const handleAddZone = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdding(true);
    try {
      await api.post('/wshm/dns/zones', { zone: addForm.zone.trim().toLowerCase(), ip: addForm.ip.trim() });
      toast.success(`Zone ${addForm.zone} created`);
      setShowAdd(false); setAddForm({ zone: '', ip: '' }); loadZones();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setAdding(false); }
  };

  const handleDeleteZone = async () => {
    if (!deletingZone || delZoneLoading) return;
    setDelZoneLoading(true);
    try {
      await api.delete(`/wshm/dns/zones/${deletingZone}`);
      toast.success(`Zone ${deletingZone} deleted`);
      if (expandedZone === deletingZone) setExpandedZone(null);
      setDeletingZone(null); loadZones();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setDelZoneLoading(false); }
  };

  const handleToggleDnssec = async (zone: Zone) => {
    setDnssecLoading(zone.zone_name);
    try {
      if (zone.dnssec_enabled) await api.delete(`/wshm/dns/dnssec/${zone.zone_name}`);
      else                     await api.post(`/wshm/dns/dnssec/${zone.zone_name}/sign`);
      toast.success(`DNSSEC ${zone.dnssec_enabled ? 'disabled' : 'enabled'} for ${zone.zone_name}`);
      loadZones();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setDnssecLoading(''); }
  };

  const handleAddRecord = async (zone: string) => {
    setAddingRecord(true);
    try {
      const body: Record<string, unknown> = {
        name: addRecord.name, type: addRecord.type,
        ttl: parseInt(addRecord.ttl) || 300, content: addRecord.content,
      };
      if (addRecord.type === 'MX') body.priority = parseInt(addRecord.priority) || 10;
      await api.post(`/wshm/dns/zones/${zone}/records`, body);
      toast.success(`${addRecord.type} record added to ${zone}`);
      setAddRecord(BLANK_RECORD);
      await loadRecords(zone);
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setAddingRecord(false); }
  };

  const handleDeleteRecord = async () => {
    if (!deletingRecord || delRecordLoading) return;
    setDelRecordLoading(true);
    try {
      await api.delete(`/wshm/dns/zones/${deletingRecord.zone}/records`, {
        data: { name: deletingRecord.name, type: deletingRecord.type },
      });
      toast.success(`${deletingRecord.type} record deleted`);
      await loadRecords(deletingRecord.zone);
      setDeletingRecord(null);
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setDelRecordLoading(false); }
  };

  const syncDns = async () => {
    try { await api.post('/wshm/dns/cluster/sync'); toast.success('DNS reloaded successfully'); }
    catch (err) { toast.error(getErrorMessage(err)); }
  };

  // ─── Derived ─────────────────────────────────────────────────────

  const filtered    = zones.filter((z) => !search || z.zone_name.includes(search.toLowerCase()) || (z.username ?? '').toLowerCase().includes(search.toLowerCase()));
  const signedCount = zones.filter((z) => z.dnssec_enabled).length;

  // ─── Render ──────────────────────────────────────────────────────

  return (
    <>
      <Header
        title="DNS Zone Management"
        subtitle="All DNS zones across all accounts"
        actions={
          <div className="flex items-center gap-2">
            <button className="btn btn-secondary btn-sm" onClick={syncDns}><RefreshCw size={13} /> Sync DNS</button>
            <button className="btn btn-primary btn-sm" onClick={() => setShowAdd(true)}><Plus size={13} /> Add Zone</button>
          </div>
        }
      />

      <main className="p-6 flex-1 space-y-4">

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: 'Total Zones',   value: String(zones.length), color: 'text-[#4669fa]' },
            { label: 'DNSSEC Signed', value: String(signedCount),  color: 'text-green-600' },
            { label: 'DNS Backend',   value: 'PowerDNS',           color: 'text-slate-600' },
          ].map((s) => (
            <div key={s.label} className="card p-4">
              <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
              <div className="text-xs text-slate-400 mt-0.5">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Zone list */}
        <div className="card overflow-hidden">
          {/* Toolbar */}
          <div className="p-4 border-b border-slate-100 flex items-center gap-3">
            <div className="relative flex-1 max-w-xs">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text" placeholder="Search zones or accounts…" value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-400 bg-slate-50"
              />
            </div>
            <span className="text-sm text-slate-400 ml-auto shrink-0">
              {filtered.length} / {zones.length} zone{zones.length !== 1 ? 's' : ''}
            </span>
            <button className="btn btn-secondary btn-sm shrink-0" onClick={loadZones}><RefreshCw size={13} /> Refresh</button>
          </div>

          {loading ? (
            <div className="flex justify-center py-14"><Loader size={20} className="animate-spin text-slate-300" /></div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">
              {search ? `No zones match "${search}"` : 'No DNS zones yet. Use "Add Zone" to create one.'}
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left">
                  <th className="w-8 px-4 py-2.5" />
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Zone</th>
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Account</th>
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Backend</th>
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">DNSSEC</th>
                  <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wide text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((zone) => {
                  const isExp = expandedZone === zone.zone_name;
                  const zRecs = records[zone.zone_name] ?? [];
                  const rLoading = recsLoading[zone.zone_name];

                  return (
                    <Fragment key={zone.zone_name}>
                      {/* Zone row */}
                      <tr
                        className={`border-b border-slate-100 cursor-pointer transition-colors ${isExp ? 'bg-blue-50/60' : 'hover:bg-slate-50/60'}`}
                        onClick={() => toggleExpand(zone.zone_name)}
                      >
                        <td className="px-4 py-3 text-slate-400">
                          {isExp ? <ChevronDown size={13} className="text-[#4669fa]" /> : <ChevronRight size={13} />}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Globe size={13} className="text-slate-400 shrink-0" />
                            <span className="font-semibold text-slate-800">{zone.zone_name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3"><span className="badge badge-gray text-xs">{zone.username || '—'}</span></td>
                        <td className="px-4 py-3"><span className="text-xs text-slate-500">{zone.backend}</span></td>
                        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => handleToggleDnssec(zone)}
                            disabled={!!dnssecLoading}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-all ${
                              zone.dnssec_enabled
                                ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100'
                                : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                            } disabled:opacity-50`}
                          >
                            {dnssecLoading === zone.zone_name
                              ? <Loader size={11} className="animate-spin" />
                              : zone.dnssec_enabled ? <Shield size={11} /> : <ShieldOff size={11} />}
                            {zone.dnssec_enabled ? 'Signed' : 'Unsigned'}
                          </button>
                        </td>
                        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end">
                            <button
                              onClick={() => setDeletingZone(zone.zone_name)}
                              className="p-1.5 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                              title="Delete zone"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Records panel */}
                      {isExp && (
                        <tr className="border-b border-slate-200">
                          <td colSpan={6} className="p-0">
                            <div className="bg-slate-50/80 px-6 py-4 border-t border-blue-100">

                              {rLoading ? (
                                <div className="flex items-center gap-2 py-3 text-slate-400 text-xs">
                                  <Loader size={13} className="animate-spin" /> Loading records…
                                </div>
                              ) : zRecs.length === 0 ? (
                                <p className="text-xs text-slate-400 py-2">No records found for this zone.</p>
                              ) : (
                                <div className="overflow-hidden rounded-lg border border-slate-200 mb-4 bg-white">
                                  <table className="w-full">
                                    <thead>
                                      <tr className="bg-slate-100 border-b border-slate-200 text-left">
                                        {['Name', 'TTL', 'Type', 'Content', ''].map((h) => (
                                          <th key={h} className="px-3 py-2 text-[10px] font-semibold text-slate-500 uppercase tracking-wide">{h}</th>
                                        ))}
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 text-xs">
                                      {zRecs.map((rec, i) => (
                                        <tr key={`${rec.name}-${rec.type}-${i}`} className="hover:bg-slate-50/60">
                                          <td className="px-3 py-2 font-mono font-semibold text-slate-700 w-32">{rec.name}</td>
                                          <td className="px-3 py-2 text-slate-400 w-16">{rec.ttl}</td>
                                          <td className="px-3 py-2 w-20">
                                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${TYPE_COLORS[rec.type] ?? 'bg-slate-100 text-slate-600'}`}>
                                              {rec.type}
                                            </span>
                                          </td>
                                          <td className="px-3 py-2 font-mono text-slate-600 max-w-sm truncate" title={rec.content}>{rec.content}</td>
                                          <td className="px-3 py-2 w-8">
                                            <button
                                              onClick={() => setDeletingRecord({ zone: zone.zone_name, name: rec.name, type: rec.type })}
                                              className="p-1 rounded text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors"
                                            >
                                              <Trash2 size={11} />
                                            </button>
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}

                              {/* Add record form */}
                              <div className="flex flex-wrap items-end gap-2">
                                <div>
                                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Name</label>
                                  <input type="text" placeholder="@ or subdomain" value={addRecord.name}
                                    onChange={(e) => setAddRecord((p) => ({ ...p, name: e.target.value }))}
                                    className="w-28 px-2 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-400 bg-white font-mono" />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Type</label>
                                  <select value={addRecord.type}
                                    onChange={(e) => setAddRecord((p) => ({ ...p, type: e.target.value }))}
                                    className="px-2 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-400 bg-white">
                                    {RECORD_TYPES.map((t) => <option key={t}>{t}</option>)}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">TTL</label>
                                  <input type="number" value={addRecord.ttl}
                                    onChange={(e) => setAddRecord((p) => ({ ...p, ttl: e.target.value }))}
                                    className="w-20 px-2 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-400 bg-white" />
                                </div>
                                {addRecord.type === 'MX' && (
                                  <div>
                                    <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Priority</label>
                                    <input type="number" value={addRecord.priority}
                                      onChange={(e) => setAddRecord((p) => ({ ...p, priority: e.target.value }))}
                                      className="w-20 px-2 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-400 bg-white" />
                                  </div>
                                )}
                                <div className="flex-1 min-w-[160px]">
                                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">
                                    {addRecord.type === 'A' || addRecord.type === 'AAAA' ? 'IP Address' :
                                      addRecord.type === 'TXT' ? 'Text Value' : 'Target / Content'}
                                  </label>
                                  <input type="text"
                                    placeholder={
                                      addRecord.type === 'A' ? '203.0.113.10' :
                                      addRecord.type === 'MX' ? 'mail.example.com' :
                                      addRecord.type === 'TXT' ? 'v=spf1 ip4:… ~all' :
                                      addRecord.type === 'CNAME' ? 'target.example.com' : ''
                                    }
                                    value={addRecord.content}
                                    onChange={(e) => setAddRecord((p) => ({ ...p, content: e.target.value }))}
                                    className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-400 bg-white font-mono" />
                                </div>
                                <button
                                  onClick={() => handleAddRecord(zone.zone_name)}
                                  disabled={addingRecord || !addRecord.content.trim()}
                                  className="btn btn-primary btn-sm shrink-0"
                                >
                                  {addingRecord ? <Loader size={12} className="animate-spin" /> : <Plus size={12} />}
                                  Add Record
                                </button>
                              </div>

                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </main>

      {/* Add Zone Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-base font-semibold text-slate-800">Add DNS Zone</h2>
              <button className="text-slate-400 hover:text-slate-600" onClick={() => setShowAdd(false)}><X size={18} /></button>
            </div>
            <form onSubmit={handleAddZone} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Domain Name</label>
                <input type="text" required placeholder="example.com" value={addForm.zone}
                  onChange={(e) => setAddForm((f) => ({ ...f, zone: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400" />
                <p className="text-[11px] text-slate-400 mt-1">Creates A, www, mail, and MX records automatically</p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Default IP Address</label>
                <input type="text" required placeholder={SERVER_HOST} value={addForm.ip}
                  onChange={(e) => setAddForm((f) => ({ ...f, ip: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400" />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowAdd(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={adding}>
                  {adding ? <Loader size={12} className="animate-spin" /> : <Plus size={12} />} Create Zone
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog open={!!deletingZone} onClose={() => setDeletingZone(null)} onConfirm={handleDeleteZone}
        title="Delete DNS Zone" loading={delZoneLoading} variant="danger"
        message={`Permanently delete zone "${deletingZone}" and all its records? This cannot be undone.`}
        confirmLabel="Delete Zone" />

      <ConfirmDialog open={!!deletingRecord} onClose={() => setDeletingRecord(null)} onConfirm={handleDeleteRecord}
        title="Delete DNS Record" loading={delRecordLoading} variant="danger"
        message={deletingRecord ? `Delete all ${deletingRecord.type} records for "${deletingRecord.name}" in ${deletingRecord.zone}?` : ''}
        confirmLabel="Delete Record" />
    </>
  );
}
