'use client';
import { useState, useEffect, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { getErrorMessage } from '@/lib/api';
import { Server, Lock, User, Shield } from 'lucide-react';
import toast from 'react-hot-toast';

export default function LoginPage() {
  const { login, user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  // Already authenticated — send to dashboard
  useEffect(() => {
    if (!authLoading && user && user.role === 'admin') router.replace('/dashboard');
  }, [user, authLoading, router]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(username, password);
      router.push('/dashboard');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // Don't flash the login form while we check if already logged in
  if (authLoading || (user && user.role === 'admin')) return null;

  return (
    <div className="min-h-screen flex bg-[#1d1d1d] overflow-hidden">
      {/* Left panel */}
      <div className="hidden lg:flex w-1/2 bg-[#131313] flex-col justify-between p-16 relative border-r border-slate-900/60">
        <div className="absolute top-[-20%] left-[-20%] w-[80%] h-[80%] rounded-full bg-[#00DFAB]/5 blur-[120px] pointer-events-none" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[60%] h-[60%] rounded-full bg-[#00b88d]/5 blur-[150px] pointer-events-none" />

        <div className="flex items-center gap-3 z-10">
          <div className="w-10 h-10 bg-gradient-to-tr from-[#00DFAB] to-[#00b88d] rounded-xl flex items-center justify-center text-[#1d1d1d] font-black shadow-md shadow-[#00DFAB]/10 border border-[#00DFAB]/20">W.</div>
          <span className="text-white font-extrabold text-lg tracking-tight">Websouls WSHM</span>
        </div>

        <div className="z-10 max-w-lg space-y-8">
          <div className="w-14 h-14 bg-[#00DFAB]/10 rounded-2xl flex items-center justify-center border border-[#00DFAB]/20">
            <Server size={26} className="text-[#00DFAB]" />
          </div>
          <div className="space-y-4">
            <h2 className="text-white text-4xl font-extrabold leading-tight tracking-tight">
              Full Server Control <br />at Your Fingertips.
            </h2>
            <p className="text-slate-400 text-sm leading-relaxed max-w-md font-medium">
              Manage accounts, packages, security parameters, and monitor infrastructure telemetry metrics in real-time.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4 pt-4">
            {[
              { label: 'Hosting Accounts', value: 'Unlimited scale', icon: User },
              { label: 'System Monitoring', value: 'Real-time SSE', icon: Activity },
              { label: 'Server Firewall', value: 'Full nftables', icon: Shield },
              { label: 'Multi-resellers', value: 'Complete ACLs', icon: Server },
            ].map(({ label, value, icon: Icon }) => (
              <div key={label} className="bg-slate-950/40 border border-slate-900/60 rounded-xl p-4 shadow-sm">
                <Icon size={16} className="text-[#00DFAB] mb-2" />
                <div className="text-slate-100 text-xs font-bold">{value}</div>
                <div className="text-slate-500 text-[11px] font-semibold uppercase mt-0.5 tracking-wider">{label}</div>
              </div>
            ))}
          </div>
        </div>

        <p className="text-slate-600 text-xs font-semibold z-10">Websouls ServerAPI v1.0 · Powered by Fastify + Next.js</p>
      </div>

      {/* Right panel */}
      <div className="flex-1 flex items-center justify-center p-8 relative">
        <div className="absolute top-[20%] right-[-10%] w-[50%] h-[50%] rounded-full bg-[#00DFAB]/5 blur-[120px] pointer-events-none" />
        <div className="w-full max-w-[390px] z-10">
          <div className="lg:hidden flex items-center gap-2 mb-8 animate-fade-in">
            <div className="w-8 h-8 bg-gradient-to-tr from-[#00DFAB] to-[#00b88d] rounded-lg flex items-center justify-center text-[#1d1d1d] font-black text-sm">W.</div>
            <span className="font-extrabold text-white">Websouls WSHM</span>
          </div>

          <div className="mb-8">
            <h1 className="text-2xl font-extrabold text-white tracking-tight">Administrator Login</h1>
            <p className="text-slate-400 text-sm mt-1.5 font-medium">Sign in with your root server credentials</p>
          </div>

          <div className="bg-[#131313]/40 backdrop-blur-xl border border-slate-800/80 rounded-2xl p-7 shadow-2xl">
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="text-slate-300 text-xs font-semibold uppercase tracking-wider mb-2 block">Username</label>
                <div className="relative">
                  <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    className="w-full bg-slate-950/50 border border-slate-800/80 text-white placeholder-slate-600 rounded-xl pl-10 pr-4 py-3 text-sm outline-none focus:border-[#00DFAB] focus:bg-slate-950/80 focus:ring-4 focus:ring-[#00DFAB]/10 transition-all"
                    placeholder="admin"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    autoComplete="username"
                  />
                </div>
              </div>
              <div>
                <label className="text-slate-300 text-xs font-semibold uppercase tracking-wider mb-2 block">Password</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    type="password"
                    className="w-full bg-slate-950/50 border border-slate-800/80 text-white placeholder-slate-600 rounded-xl pl-10 pr-4 py-3 text-sm outline-none focus:border-[#00DFAB] focus:bg-slate-950/80 focus:ring-4 focus:ring-[#00DFAB]/10 transition-all"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full cursor-pointer flex items-center justify-center gap-2 bg-gradient-to-r from-[#00DFAB] to-[#00b88d] hover:from-[#00c698] hover:to-[#009470] text-[#1d1d1d] font-extrabold py-3 px-4 rounded-xl text-sm border-0 shadow-lg shadow-[#00DFAB]/20 hover:shadow-[#00DFAB]/35 transition-all duration-200"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-[#1d1d1d]/30 border-t-[#1d1d1d] rounded-full animate-spin" />
                ) : (
                  <><Shield size={14} /> Sign In to WSHM</>
                )}
              </button>
            </form>
          </div>

          <div className="mt-5 p-4 bg-[#00DFAB]/5 border border-[#00DFAB]/10 rounded-xl">
            <p className="text-slate-400 text-xs flex items-start gap-2.5 font-medium leading-relaxed">
              <Shield size={14} className="mt-0.5 shrink-0 text-[#00DFAB]" />
              <span>This is a privileged WSHM administrator portal. All transactions and configuration commands are written to the audit log.</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Activity({ size, className }: { size: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
    </svg>
  );
}
