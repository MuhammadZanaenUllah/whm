'use client';
import { useEffect, useRef, useState } from 'react';
import Header from '@/components/layout/Header';
import { AlertTriangle, Wifi, WifiOff, Loader } from 'lucide-react';
import '@xterm/xterm/css/xterm.css';

type Status = 'connecting' | 'connected' | 'disconnected' | 'error';

// Derived once from NEXT_PUBLIC_API_URL so the server IP only ever lives in one place (.env.local).
const API_URL = (() => {
  try { return new URL(process.env.NEXT_PUBLIC_API_URL || 'https://localhost:2087'); }
  catch { return new URL('https://localhost:2087'); }
})();
const API_HOST = API_URL.hostname;
// The real backend route is /wshm/terminal/ws on the same host/port/scheme
// everything else talks to (serverapi's own Fastify server, via
// @fastify/websocket) — not a separate nginx proxy on a hardcoded port 8080,
// which nothing in this stack actually listens on.
const TERMINAL_WS_URL = (token: string) =>
  `${API_URL.protocol === 'https:' ? 'wss' : 'ws'}://${API_URL.host}/wshm/terminal/ws?token=${token}`;

export default function TerminalPage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<import('@xterm/xterm').Terminal | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const [status, setStatus] = useState<Status>('connecting');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let term: import('@xterm/xterm').Terminal;
    let ws: WebSocket;
    let fitAddon: import('@xterm/addon-fit').FitAddon;

    async function init() {
      if (!containerRef.current) return;

      const { Terminal } = await import('@xterm/xterm');
      const { FitAddon } = await import('@xterm/addon-fit');
      term = new Terminal({
        cursorBlink: true,
        fontFamily: '"JetBrains Mono", "Fira Code", "Cascadia Code", monospace',
        fontSize: 14,
        lineHeight: 1.4,
        theme: {
          background: '#0a0f1a',
          foreground: '#e2e8f0',
          cursor: '#38bdf8',
          cursorAccent: '#0a0f1a',
          selectionBackground: 'rgba(56,189,248,0.25)',
          black: '#1e293b',
          brightBlack: '#334155',
          red: '#f87171',
          brightRed: '#fca5a5',
          green: '#4ade80',
          brightGreen: '#86efac',
          yellow: '#fbbf24',
          brightYellow: '#fde68a',
          blue: '#60a5fa',
          brightBlue: '#93c5fd',
          magenta: '#c084fc',
          brightMagenta: '#d8b4fe',
          cyan: '#22d3ee',
          brightCyan: '#67e8f9',
          white: '#e2e8f0',
          brightWhite: '#f8fafc',
        },
        scrollback: 5000,
        allowTransparency: false,
      });

      fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.open(containerRef.current);
      fitAddon.fit();
      termRef.current = term;

      // Resize observer
      const ro = new ResizeObserver(() => { try { fitAddon.fit(); } catch {} });
      ro.observe(containerRef.current);

      const token = localStorage.getItem('wshm_token') || '';
      const wsUrl = TERMINAL_WS_URL(token);

      term.writeln(`\x1b[2m\x1b[36mConnecting to root@${API_HOST}...\x1b[0m\r\n`);

      ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setStatus('connected');
        // Send initial resize
        const dims = fitAddon.proposeDimensions();
        if (dims) ws.send(JSON.stringify({ type: 'resize', cols: dims.cols, rows: dims.rows }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as { type: string; data?: string; message?: string; exitCode?: number };
          if (msg.type === 'output' && msg.data) term.write(msg.data);
          else if (msg.type === 'ready') setStatus('connected');
          else if (msg.type === 'error') {
            setStatus('error');
            setErrorMsg(msg.message ?? 'Connection error');
            term.writeln(`\r\n\x1b[31mError: ${msg.message}\x1b[0m`);
          } else if (msg.type === 'exit') {
            setStatus('disconnected');
            term.writeln(`\r\n\x1b[33mSession ended (exit ${msg.exitCode ?? 0})\x1b[0m`);
          }
        } catch {}
      };

      ws.onerror = () => {
        setStatus('error');
        setErrorMsg('WebSocket connection failed');
        term.writeln('\r\n\x1b[31mConnection failed. Check your network or try refreshing.\x1b[0m');
      };

      ws.onclose = (e) => {
        setStatus((prev) => prev === 'error' ? 'error' : 'disconnected');
        if (e.code !== 1000) term.writeln(`\r\n\x1b[33mDisconnected (code ${e.code})\x1b[0m`);
      };

      // Forward keyboard input
      term.onData((data) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'input', data }));
        }
      });

      // Forward resize
      term.onResize(({ cols, rows }) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'resize', cols, rows }));
        }
      });

      return () => {
        ro.disconnect();
        ws.close();
        term.dispose();
      };
    }

    const cleanup = init();
    return () => { cleanup.then((fn) => fn?.()); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reconnect = () => {
    setStatus('connecting');
    setErrorMsg('');
    if (wsRef.current) wsRef.current.close();
    if (termRef.current) termRef.current.clear();
    // Reload the page to re-init
    window.location.reload();
  };

  const statusBadge = {
    connecting: <span className="flex items-center gap-1.5 text-xs text-amber-400 font-semibold"><Loader size={12} className="animate-spin" /> Connecting</span>,
    connected:  <span className="flex items-center gap-1.5 text-xs text-green-400 font-semibold"><Wifi size={12} /> Connected</span>,
    disconnected: <span className="flex items-center gap-1.5 text-xs text-slate-400 font-semibold"><WifiOff size={12} /> Disconnected</span>,
    error: <span className="flex items-center gap-1.5 text-xs text-red-400 font-semibold"><WifiOff size={12} /> Error</span>,
  }[status];

  return (
    <>
      <Header title="Root Terminal" subtitle="Direct server shell access — all commands are logged" />
      <main className="p-6 flex-1 flex flex-col gap-4 h-[calc(100vh-64px)] max-h-[calc(100vh-64px)] overflow-hidden">

        {/* Warning */}
        <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-xl shrink-0">
          <AlertTriangle size={18} className="text-red-500 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold text-red-700 text-sm">Root Shell Warning</div>
            <p className="text-red-600 text-xs mt-1 leading-relaxed">
              This terminal provides full root access to the server. Every command is logged to the audit trail with your identity and IP. Use with extreme caution.
            </p>
          </div>
        </div>

        {/* Terminal card */}
        <div className="flex-1 flex flex-col rounded-2xl overflow-hidden border border-slate-200/80 shadow-xl" style={{ minHeight: 0 }}>
          {/* Title bar */}
          <div className="flex items-center gap-2 px-4 py-2.5 bg-[#0a0f1a] border-b border-slate-800/60 shrink-0">
            <div className="flex gap-1.5">
              <span className="w-3 h-3 rounded-full bg-red-500/80" />
              <span className="w-3 h-3 rounded-full bg-amber-400/80" />
              <span className="w-3 h-3 rounded-full bg-green-500/80" />
            </div>
            <span className="flex-1 text-center text-slate-500 text-xs font-mono">root@{API_HOST} — WSHM Terminal</span>
            <div className="flex items-center gap-3">
              {statusBadge}
              {(status === 'disconnected' || status === 'error') && (
                <button
                  onClick={reconnect}
                  className="text-xs text-blue-400 hover:text-blue-300 font-semibold transition-colors"
                >
                  Reconnect
                </button>
              )}
            </div>
          </div>

          {/* Error banner */}
          {status === 'error' && errorMsg && (
            <div className="bg-red-950/50 border-b border-red-900/50 px-4 py-2 text-xs text-red-300 font-medium shrink-0">
              {errorMsg}
            </div>
          )}

          {/* xterm.js mount point */}
          <div
            ref={containerRef}
            className="flex-1 bg-[#0a0f1a]"
            style={{ padding: '8px 4px' }}
          />
        </div>
      </main>
    </>
  );
}
