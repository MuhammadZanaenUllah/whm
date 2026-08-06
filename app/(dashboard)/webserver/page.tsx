'use client';
import { Fragment, useEffect, useState, useCallback } from 'react';
import Header from '@/components/layout/Header';
import api, { getErrorMessage } from '@/lib/api';
import toast from 'react-hot-toast';
import {
  Server, RefreshCw, CheckCircle, AlertCircle, Loader,
  ToggleLeft, ToggleRight, Download, Plus, Trash2,
  RotateCw, Star, ChevronDown, ChevronRight, Settings, Package, Zap,
} from 'lucide-react';
import ConfirmDialog from '@/components/ui/ConfirmDialog';

// ─── Types ──────────────────────────────────────────────────────────────────

interface WebServerInfo { name: string; status: 'active' | 'inactive' | 'unknown' | 'not_installed'; }
interface WebserverConfig { webServers: WebServerInfo[]; activeWebServer: string; }

interface PhpVersion {
  version: string;
  installed: boolean;
  fpmStatus: 'active' | 'inactive' | 'not_installed';
  isDefault: boolean;
  poolCount: number;
  pools: string[];
}

// ─── Constants ───────────────────────────────────────────────────────────────

const ALL_PHP_VERSIONS = ['8.1', '8.2', '8.3', '8.4'];

const COMMON_EXTENSIONS = [
  'opcache', 'redis', 'imagick', 'gd', 'intl', 'mbstring',
  'soap', 'xdebug', 'zip', 'curl', 'bcmath', 'xml', 'pdo', 'mysqli',
];

const PHP_INI_FIELDS: Array<{
  key: string; label: string; hint: string;
  type: 'text' | 'select'; options?: string[];
}> = [
  { key: 'memory_limit',         label: 'Memory Limit',          hint: 'e.g. 256M',  type: 'text' },
  { key: 'upload_max_filesize',  label: 'Upload Max Filesize',   hint: 'e.g. 64M',   type: 'text' },
  { key: 'post_max_size',        label: 'POST Max Size',         hint: 'e.g. 64M',   type: 'text' },
  { key: 'max_execution_time',   label: 'Max Execution Time (s)', hint: 'e.g. 60',   type: 'text' },
  { key: 'max_input_time',       label: 'Max Input Time (s)',    hint: 'e.g. 120',   type: 'text' },
  { key: 'max_input_vars',       label: 'Max Input Vars',        hint: 'e.g. 3000',  type: 'text' },
  { key: 'display_errors',       label: 'Display Errors',        hint: '',           type: 'select', options: ['Off', 'On'] },
  { key: 'session.gc_maxlifetime', label: 'Session Lifetime (s)', hint: 'e.g. 1440', type: 'text' },
];

const SERVER_DISPLAY: Record<string, string> = {
  apache2: 'Apache2', nginx: 'Nginx', litespeed: 'LiteSpeed', openlitespeed: 'OpenLiteSpeed',
};

// ─── Page ────────────────────────────────────────────────────────────────────

export default function WebserverPage() {
  // Web server
  const [config, setConfig] = useState<WebserverConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(true);
  const [switching, setSwitching] = useState('');
  const [confirmSrv, setConfirmSrv] = useState<WebServerInfo | null>(null);

  // PHP versions
  const [phpVersions, setPhpVersions] = useState<PhpVersion[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(true);
  const [installingVersion, setInstallingVersion] = useState('');
  const [removingVersion, setRemovingVersion] = useState('');
  const [restartingFpm, setRestartingFpm] = useState('');
  const [settingDefault, setSettingDefault] = useState('');
  const [confirmRemove, setConfirmRemove] = useState('');
  const [expandedPools, setExpandedPools] = useState<Set<string>>(new Set());

  // PHP ini
  const [iniVersion, setIniVersion] = useState('');
  const [phpIni, setPhpIni] = useState<Record<string, string>>({});
  const [iniEdits, setIniEdits] = useState<Record<string, string>>({});
  const [iniLoading, setIniLoading] = useState(false);
  const [savingKey, setSavingKey] = useState('');

  // PHP extensions
  const [extVersion, setExtVersion] = useState('');
  const [loadedExts, setLoadedExts] = useState<string[]>([]);
  const [availableExts, setAvailableExts] = useState<string[]>([]);
  const [extsLoading, setExtsLoading] = useState(false);
  const [toggling, setToggling] = useState('');
  const [installing, setInstalling] = useState('');

  // ─── Data loaders ──────────────────────────────────────────────────────────

  const loadConfig = useCallback(async () => {
    setConfigLoading(true);
    try {
      const r = await api.get('/wshm/webserver/config');
      setConfig(r.data.data);
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setConfigLoading(false); }
  }, []);

  const loadPhpVersions = useCallback(async () => {
    setVersionsLoading(true);
    try {
      const r = await api.get('/wshm/webserver/php-versions');
      const versions = r.data.data as PhpVersion[];
      setPhpVersions(versions);
      const firstInstalled = versions.find((v) => v.installed)?.version ?? '';
      if (firstInstalled) {
        setIniVersion((prev) => prev || firstInstalled);
        setExtVersion((prev) => prev || firstInstalled);
      }
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setVersionsLoading(false); }
  }, []);

  const loadPhpIni = useCallback(async (version: string) => {
    if (!version) return;
    setIniLoading(true);
    try {
      const r = await api.get(`/wshm/webserver/php-ini?version=${version}`);
      const { version: _v, ...settings } = r.data.data as Record<string, string>;
      void _v;
      setPhpIni(settings);
      setIniEdits(settings);
    } catch { setPhpIni({}); setIniEdits({}); }
    finally { setIniLoading(false); }
  }, []);

  const loadExtensions = useCallback(async (version: string) => {
    if (!version) return;
    setExtsLoading(true);
    try {
      const r = await api.get(`/wshm/webserver/php-extensions?version=${version}`);
      setLoadedExts((r.data.data.loaded as string[]).map((e: string) => e.toLowerCase()));
      setAvailableExts((r.data.data.available as string[]).map((e: string) => e.toLowerCase()));
    } catch { setLoadedExts([]); setAvailableExts([]); }
    finally { setExtsLoading(false); }
  }, []);

  useEffect(() => { loadConfig(); loadPhpVersions(); }, [loadConfig, loadPhpVersions]);
  useEffect(() => { loadPhpIni(iniVersion); }, [iniVersion, loadPhpIni]);
  useEffect(() => { loadExtensions(extVersion); }, [extVersion, loadExtensions]);

  // ─── Actions ───────────────────────────────────────────────────────────────

  const executeSwitchServer = async (srv: WebServerInfo) => {
    if (switching || config?.activeWebServer === srv.name) return;
    setSwitching(srv.name);
    const label = SERVER_DISPLAY[srv.name] ?? srv.name;
    const needsInstall = srv.status === 'not_installed' || srv.status === 'unknown';
    try {
      await api.patch('/wshm/webserver/config', { activeServer: srv.name });
      toast.success(needsInstall ? `${label} installed and activated` : `Switched to ${label}`);
      loadConfig();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSwitching(''); }
  };

  const installVersion = async (version: string) => {
    setInstallingVersion(version);
    try {
      await api.post('/wshm/webserver/php-versions/install', { version });
      toast.success(`PHP ${version} installed successfully`);
      await loadPhpVersions();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setInstallingVersion(''); }
  };

  const removeVersion = async (version: string) => {
    setRemovingVersion(version);
    try {
      await api.delete(`/wshm/webserver/php-versions/${version}`);
      toast.success(`PHP ${version} removed`);
      loadPhpVersions();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setRemovingVersion(''); setConfirmRemove(''); }
  };

  const restartFpm = async (version: string) => {
    setRestartingFpm(version);
    try {
      await api.post('/wshm/webserver/php-versions/restart', { version });
      toast.success(`PHP ${version}-FPM restarted`);
      loadPhpVersions();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setRestartingFpm(''); }
  };

  const setDefaultPhp = async (version: string) => {
    setSettingDefault(version);
    try {
      await api.post('/wshm/webserver/php-versions/set-default', { version });
      toast.success(`PHP ${version} set as system default`);
      loadPhpVersions();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSettingDefault(''); }
  };

  const saveIniSetting = async (key: string, value: string) => {
    setSavingKey(key);
    try {
      await api.patch('/wshm/webserver/php-ini', { version: iniVersion, key, value });
      setPhpIni((prev) => ({ ...prev, [key]: value }));
      toast.success(`${key} updated for PHP ${iniVersion}`);
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSavingKey(''); }
  };

  const toggleExtension = async (ext: string) => {
    if (toggling) return;
    const isEnabled = loadedExts.includes(ext);
    setToggling(ext);
    try {
      await api.post('/wshm/webserver/php-extensions', { version: extVersion, extension: ext, enabled: !isEnabled });
      toast.success(`PHP ${extVersion} ${ext} ${isEnabled ? 'disabled' : 'enabled'}`);
      loadExtensions(extVersion);
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setToggling(''); }
  };

  const installExtension = async (ext: string) => {
    if (installing) return;
    setInstalling(ext);
    try {
      await api.post('/wshm/webserver/php-extensions/install', { version: extVersion, extension: ext });
      toast.success(`php${extVersion}-${ext} installed and enabled`);
      loadExtensions(extVersion);
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setInstalling(''); }
  };

  const togglePoolExpand = (version: string) =>
    setExpandedPools((prev) => {
      const next = new Set(prev);
      next.has(version) ? next.delete(version) : next.add(version);
      return next;
    });

  // ─── Derived ────────────────────────────────────────────────────────────────

  const installedVersions = phpVersions.filter((v) => v.installed);
  const uninstalledVersions = ALL_PHP_VERSIONS.filter(
    (v) => !phpVersions.some((pv) => pv.version === v && pv.installed),
  );

  // ─── Sub-components ─────────────────────────────────────────────────────────

  const FpmBadge = ({ status }: { status: string }) => {
    if (status === 'active')
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-green-700">
          <span className="w-1.5 h-1.5 rounded-full bg-green-500 shrink-0" />
          Running
        </span>
      );
    if (status === 'inactive')
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
          Stopped
        </span>
      );
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-300 shrink-0" />
        Not installed
      </span>
    );
  };

  const VersionTabs = ({
    active, onChange,
  }: { active: string; onChange: (v: string) => void }) => (
    <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
      {installedVersions.map((v) => (
        <button
          key={v.version}
          onClick={() => onChange(v.version)}
          className={`px-3 py-1 rounded-md text-xs font-semibold transition-all
            ${active === v.version ? 'bg-white text-[#4669fa] shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
        >
          PHP {v.version}
        </button>
      ))}
    </div>
  );

  // ─── Render ─────────────────────────────────────────────────────────────────

  return (
    <>
      <Header
        title="Web Server & PHP"
        subtitle="Configure web server and PHP-FPM"
        actions={
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => { loadConfig(); loadPhpVersions(); }}
          >
            <RefreshCw size={13} /> Refresh
          </button>
        }
      />
      <main className="p-6 flex-1 space-y-4">

        {/* ── Active Web Server ─────────────────────────────────────── */}
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-4">
            <Server size={15} className="text-[#4669fa]" />
            <span className="font-semibold text-slate-700 text-sm">Active Web Server</span>
            <span className="text-xs text-slate-400">— click a card to switch</span>
          </div>

          {configLoading ? (
            <div className="flex gap-3">
              {['a', 'b', 'c', 'd'].map((k) => (
                <div key={k} className="w-44 h-20 rounded-xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              {(config?.webServers ?? []).map((srv) => {
                const isActive = config?.activeWebServer === srv.name;
                const isSwitching = switching === srv.name;
                const isDisabled = !!switching && !isSwitching;
                const label = SERVER_DISPLAY[srv.name] ?? srv.name;

                const statusIcon = () => {
                  if (isSwitching) return <Loader size={14} className="animate-spin text-blue-400" />;
                  if (isActive)    return <CheckCircle size={14} className="text-[#4669fa]" />;
                  if (srv.status === 'active')   return <CheckCircle size={14} className="text-green-500" />;
                  if (srv.status === 'inactive') return <AlertCircle size={14} className="text-amber-400" />;
                  return <Download size={14} className="text-slate-300" />;
                };

                const statusText = () => {
                  if (isSwitching) return 'Switching…';
                  if (isActive)    return 'Active';
                  if (srv.status === 'active')       return 'Running — click to switch';
                  if (srv.status === 'inactive')     return 'Stopped — click to switch';
                  if (srv.status === 'not_installed') return 'Not installed — click to install';
                  return 'Unknown — click to switch';
                };

                return (
                  <button
                    key={srv.name}
                    onClick={() => !isActive && !isDisabled && setConfirmSrv(srv)}
                    disabled={isActive || isDisabled}
                    className={[
                      'flex flex-col items-start gap-1.5 px-4 py-3 rounded-xl border-2 text-sm font-medium transition-all min-w-[170px]',
                      isActive   ? 'border-[#4669fa] bg-blue-50 text-[#4669fa] cursor-default' : '',
                      !isActive && !isDisabled ? 'border-slate-200 text-slate-600 hover:border-blue-300 hover:bg-blue-50/50 cursor-pointer' : '',
                      isDisabled ? 'border-slate-100 text-slate-300 cursor-not-allowed opacity-60' : '',
                    ].join(' ')}
                  >
                    <div className="flex items-center gap-2">
                      {statusIcon()}
                      <span className="font-semibold">{label}</span>
                    </div>
                    <span className={`text-[11px] font-normal ${isActive ? 'text-blue-400' : 'text-slate-400'}`}>
                      {statusText()}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* ── PHP Versions ──────────────────────────────────────────── */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Package size={15} className="text-[#4669fa]" />
              <span className="font-semibold text-slate-700 text-sm">PHP Versions</span>
            </div>
            {uninstalledVersions.length > 0 && (
              <div className="flex gap-2 flex-wrap">
                {uninstalledVersions.map((v) => (
                  <button
                    key={v}
                    onClick={() => installVersion(v)}
                    disabled={!!installingVersion}
                    className="btn btn-secondary btn-sm"
                  >
                    {installingVersion === v
                      ? <Loader size={12} className="animate-spin" />
                      : <Plus size={12} />}
                    Install PHP {v}
                  </button>
                ))}
              </div>
            )}
          </div>

          {versionsLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : phpVersions.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">No PHP versions detected</p>
          ) : (
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left">
                    <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Version</th>
                    <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">FPM Service</th>
                    <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Pools</th>
                    <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">System Default</th>
                    <th className="px-4 py-2.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wide text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {phpVersions.map((pv) => (
                    <Fragment key={pv.version}>
                      <tr className="hover:bg-slate-50/60 transition-colors">
                        <td className="px-4 py-3 font-semibold text-slate-700">
                          PHP {pv.version}
                        </td>
                        <td className="px-4 py-3">
                          <FpmBadge status={pv.fpmStatus} />
                        </td>
                        <td className="px-4 py-3">
                          {pv.poolCount > 0 ? (
                            <button
                              onClick={() => togglePoolExpand(pv.version)}
                              className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 font-medium text-xs"
                            >
                              {pv.poolCount} pool{pv.poolCount !== 1 ? 's' : ''}
                              {expandedPools.has(pv.version)
                                ? <ChevronDown size={11} />
                                : <ChevronRight size={11} />}
                            </button>
                          ) : (
                            <span className="text-slate-400 text-xs">0 pools</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {pv.isDefault ? (
                            <span className="inline-flex items-center gap-1 text-amber-500 text-xs font-semibold">
                              <Star size={11} fill="currentColor" />
                              Default
                            </span>
                          ) : (
                            <button
                              onClick={() => setDefaultPhp(pv.version)}
                              disabled={!!settingDefault || pv.fpmStatus === 'not_installed'}
                              className="text-xs text-slate-400 hover:text-slate-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              {settingDefault === pv.version
                                ? <Loader size={11} className="animate-spin inline" />
                                : 'Set as default'}
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => restartFpm(pv.version)}
                              disabled={!!restartingFpm || pv.fpmStatus === 'not_installed'}
                              title="Restart PHP-FPM"
                              className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                            >
                              {restartingFpm === pv.version
                                ? <Loader size={13} className="animate-spin" />
                                : <RotateCw size={13} />}
                            </button>
                            <button
                              onClick={() => setConfirmRemove(pv.version)}
                              disabled={!!removingVersion || pv.isDefault}
                              title={pv.isDefault ? 'Cannot remove the default PHP version' : 'Remove PHP version'}
                              className="p-1.5 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                            >
                              {removingVersion === pv.version
                                ? <Loader size={13} className="animate-spin" />
                                : <Trash2 size={13} />}
                            </button>
                          </div>
                        </td>
                      </tr>
                      {expandedPools.has(pv.version) && pv.pools.length > 0 && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={5} className="px-4 py-2.5 pl-8">
                            <div className="flex flex-wrap gap-1.5">
                              {pv.pools.map((pool) => (
                                <span
                                  key={pool}
                                  className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 text-[11px] font-mono font-medium"
                                >
                                  {pool}
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ── PHP Configuration (php.ini) ───────────────────────────── */}
        {installedVersions.length > 0 && (
          <div className="card p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Settings size={15} className="text-[#4669fa]" />
                <span className="font-semibold text-slate-700 text-sm">PHP Configuration</span>
                <span className="text-xs text-slate-400">— php.ini settings per version</span>
              </div>
              <VersionTabs active={iniVersion} onChange={setIniVersion} />
            </div>

            {iniLoading ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {PHP_INI_FIELDS.map((f) => (
                  <div key={f.key} className="h-16 bg-slate-100 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {PHP_INI_FIELDS.map((field) => {
                  const current = phpIni[field.key] ?? '';
                  const edited  = iniEdits[field.key] ?? current;
                  const dirty   = edited !== current;

                  return (
                    <div key={field.key} className="bg-slate-50 rounded-lg border border-slate-200 p-3">
                      <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1.5">
                        {field.label}
                      </label>
                      <div className="flex items-center gap-1.5">
                        {field.type === 'select' ? (
                          <select
                            value={edited}
                            onChange={(e) =>
                              setIniEdits((prev) => ({ ...prev, [field.key]: e.target.value }))
                            }
                            className="flex-1 min-w-0 text-sm bg-white border border-slate-200 rounded px-2 py-1 text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-400"
                          >
                            {field.options?.map((o) => <option key={o}>{o}</option>)}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={edited}
                            placeholder={field.hint}
                            onChange={(e) =>
                              setIniEdits((prev) => ({ ...prev, [field.key]: e.target.value }))
                            }
                            className="flex-1 min-w-0 text-sm bg-white border border-slate-200 rounded px-2 py-1 text-slate-700 font-mono focus:outline-none focus:ring-1 focus:ring-blue-400"
                          />
                        )}
                        <button
                          onClick={() => saveIniSetting(field.key, edited)}
                          disabled={!dirty || !!savingKey}
                          className={`shrink-0 h-[30px] px-2 rounded text-xs font-semibold transition-all ${
                            dirty
                              ? 'bg-[#4669fa] text-white hover:bg-blue-700'
                              : 'bg-slate-100 text-slate-300 cursor-not-allowed'
                          }`}
                        >
                          {savingKey === field.key
                            ? <Loader size={11} className="animate-spin" />
                            : 'Save'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── PHP Extensions ────────────────────────────────────────── */}
        {installedVersions.length > 0 && (
          <div className="card p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Zap size={15} className="text-[#4669fa]" />
                <span className="font-semibold text-slate-700 text-sm">PHP Extensions</span>
                <span className="text-xs text-slate-400">— global, affects all pools</span>
              </div>
              <VersionTabs active={extVersion} onChange={setExtVersion} />
            </div>

            {extsLoading ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {COMMON_EXTENSIONS.map((e) => (
                  <div key={e} className="h-10 rounded-lg bg-slate-100 animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {COMMON_EXTENSIONS.map((ext) => {
                  const enabled      = loadedExts.includes(ext);
                  const isToggling   = toggling === ext;
                  const isInstalling = installing === ext;
                  const notInstalled = availableExts.length > 0 && !availableExts.includes(ext);

                  if (notInstalled) {
                    return (
                      <button
                        key={ext}
                        onClick={() => installExtension(ext)}
                        disabled={!!installing || !!toggling}
                        className={`flex items-center justify-between px-3 py-2.5 rounded-lg border text-sm transition-all border-dashed border-slate-200 bg-white text-slate-400 hover:border-blue-300 hover:text-blue-500 hover:bg-blue-50 ${
                          (installing && !isInstalling) || toggling ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                        }`}
                      >
                        <span className="font-mono text-xs font-medium">{ext}</span>
                        {isInstalling
                          ? <Loader size={13} className="animate-spin text-blue-400 shrink-0" />
                          : <Download size={13} className="shrink-0" />}
                      </button>
                    );
                  }

                  return (
                    <button
                      key={ext}
                      onClick={() => toggleExtension(ext)}
                      disabled={!!toggling || !!installing}
                      className={`flex items-center justify-between px-3 py-2.5 rounded-lg border text-sm transition-all ${
                        enabled
                          ? 'bg-green-50 border-green-200 text-green-700 hover:bg-green-100'
                          : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                      } ${(toggling && !isToggling) || installing ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                    >
                      <span className="font-mono text-xs font-medium">{ext}</span>
                      {isToggling ? (
                        <Loader size={13} className="animate-spin text-slate-400" />
                      ) : enabled ? (
                        <ToggleRight size={16} className="text-green-500 shrink-0" />
                      ) : (
                        <ToggleLeft size={16} className="text-slate-300 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

      </main>

      {/* ── Confirm web server switch ──────────────────────────────── */}
      {confirmSrv && (
        <ConfirmDialog
          open
          onClose={() => setConfirmSrv(null)}
          onConfirm={() => { const s = confirmSrv; setConfirmSrv(null); executeSwitchServer(s); }}
          title={
            confirmSrv.status === 'not_installed'
              ? `Install ${SERVER_DISPLAY[confirmSrv.name] ?? confirmSrv.name}`
              : `Switch to ${SERVER_DISPLAY[confirmSrv.name] ?? confirmSrv.name}`
          }
          message={
            confirmSrv.status === 'not_installed'
              ? `Install and activate ${SERVER_DISPLAY[confirmSrv.name]}? This will download and configure the server (may take 1–2 minutes).`
              : `Switch the active web server to ${SERVER_DISPLAY[confirmSrv.name]}? The current server will be stopped.`
          }
          confirmLabel={confirmSrv.status === 'not_installed' ? 'Install & Activate' : 'Switch'}
          variant="primary"
        />
      )}

      {/* ── Confirm PHP version removal ────────────────────────────── */}
      {confirmRemove && (
        <ConfirmDialog
          open
          onClose={() => setConfirmRemove('')}
          onConfirm={() => removeVersion(confirmRemove)}
          title={`Remove PHP ${confirmRemove}`}
          message={`Remove PHP ${confirmRemove}? This will uninstall php${confirmRemove}-fpm and its packages. All associated pool configs must be deleted first.`}
          confirmLabel="Remove"
          variant="danger"
        />
      )}
    </>
  );
}
