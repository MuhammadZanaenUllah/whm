'use client';
import { useEffect, useRef, useState } from 'react';
import { Bell, HelpCircle, Shield, AlertTriangle, ShieldAlert, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import api from '@/lib/api';

interface Notification {
  id: string;
  type: 'alert' | 'scan';
  title: string;
  message: string;
  timestamp: string;
  severity: 'warning' | 'error' | 'critical';
}

interface Props { title: string; subtitle?: string; actions?: React.ReactNode; }

export default function Header({ title, subtitle, actions }: Props) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const panelRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = () => {
    api.get('/wshm/notifications').then((r) => setNotifications(r.data.data || [])).catch(() => {});
  };

  useEffect(() => {
    fetchNotifications();
    const id = setInterval(fetchNotifications, 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const SEVERITY_ICON: Record<string, React.ReactNode> = {
    warning: <AlertTriangle size={13} className="text-amber-500 shrink-0" />,
    error: <ShieldAlert size={13} className="text-red-500 shrink-0" />,
    critical: <ShieldAlert size={13} className="text-red-600 shrink-0" />,
  };

  return (
    <header className="h-16 bg-white/70 backdrop-blur-md border-b border-slate-200/80 flex items-center justify-between px-8 sticky top-0 z-20">
      <div>
        <h1 className="font-extrabold text-slate-900 text-lg tracking-tight">{title}</h1>
        {subtitle && <p className="text-slate-500 text-xs font-medium mt-0.5">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-3">
        {actions}
        <button className="p-2.5 rounded-xl border border-slate-200/60 bg-white/80 hover:bg-slate-50 text-slate-500 hover:text-slate-800 transition-all cursor-pointer">
          <HelpCircle size={17} />
        </button>

        {/* Notification Bell */}
        <div className="relative" ref={panelRef}>
          <button
            onClick={() => setOpen((v) => !v)}
            className="p-2.5 rounded-xl border border-slate-200/60 bg-white/80 hover:bg-slate-50 text-slate-500 hover:text-slate-800 transition-all relative cursor-pointer"
          >
            <Bell size={17} />
            {notifications.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full ring-2 ring-white" />
            )}
          </button>

          {open && (
            <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                <span className="text-sm font-semibold text-slate-700">Notifications</span>
                <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-600"><X size={14} /></button>
              </div>
              {notifications.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-sm">No notifications</div>
              ) : (
                <ul className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {notifications.map((n) => (
                    <li key={n.id} className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50">
                      {SEVERITY_ICON[n.severity]}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-700 truncate">{n.title}</p>
                        <p className="text-[11px] text-slate-500 truncate">{n.message}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">{new Date(n.timestamp).toLocaleString()}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 ml-1 bg-blue-600/10 border border-blue-500/10 px-3 py-1.5 rounded-xl shadow-sm">
          <Shield size={13} className="text-blue-600" />
          <span className="text-[11px] font-extrabold text-blue-600 tracking-wider uppercase">{user?.role}</span>
        </div>
      </div>
    </header>
  );
}
