'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, Filter, Search, Trash2, Copy, Check, AlertCircle, CheckCircle, Info, AlertTriangle } from 'lucide-react';

interface LogEntry {
  id: string;
  timestamp: string;
  level: 'INFO' | 'WARNING' | 'ERROR' | 'SUCCESS' | 'DEBUG';
  category: string;
  message: string;
  details?: string;
  userId?: string;
}

export default function LogsPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const authCheckedRef = useRef(false);

  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [filterLevel, setFilterLevel] = useState<'ALL' | 'INFO' | 'WARNING' | 'ERROR' | 'SUCCESS' | 'DEBUG'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const [copied, setCopied] = useState(false);
  const logsEndRef = useRef<HTMLDivElement>(null);

  // Verificar autenticação
  useEffect(() => {
    if (authLoading) return;
    
    if (!authCheckedRef.current) {
      authCheckedRef.current = true;
      if (!isAuthenticated) {
        router.push('/login');
      }
    }
  }, [authLoading, isAuthenticated, router]);

  // Carregar logs simulados
  useEffect(() => {
    if (!isAuthenticated) return;

    const initialLogs: LogEntry[] = [
      { id: '1', timestamp: new Date(Date.now() - 60000).toISOString(), level: 'INFO', category: 'SISTEMA', message: 'Aplicação iniciada com sucesso', userId: 'user_001' },
      { id: '2', timestamp: new Date(Date.now() - 50000).toISOString(), level: 'SUCCESS', category: 'AUTENTICAÇÃO', message: 'Usuário autenticado com sucesso', userId: 'user_001' },
      { id: '3', timestamp: new Date(Date.now() - 45000).toISOString(), level: 'INFO', category: 'DASHBOARD', message: 'Dashboard carregado', userId: 'user_001' },
      { id: '4', timestamp: new Date(Date.now() - 40000).toISOString(), level: 'SUCCESS', category: 'DADOS', message: 'Dados de operações sincronizados', userId: 'user_001' },
      { id: '5', timestamp: new Date(Date.now() - 35000).toISOString(), level: 'INFO', category: 'API', message: 'Conexão com servidor estabelecida', userId: 'user_001' },
      { id: '6', timestamp: new Date(Date.now() - 30000).toISOString(), level: 'WARNING', category: 'PERFORMANCE', message: 'Latência elevada detectada (125ms)', userId: 'user_001' },
      { id: '7', timestamp: new Date(Date.now() - 25000).toISOString(), level: 'INFO', category: 'ANALYTICS', message: 'Análises atualizadas', userId: 'user_001' },
      { id: '8', timestamp: new Date(Date.now() - 20000).toISOString(), level: 'SUCCESS', category: 'CACHE', message: 'Cache atualizado com sucesso', userId: 'user_001' },
      { id: '9', timestamp: new Date(Date.now() - 15000).toISOString(), level: 'INFO', category: 'SIMULADOR', message: 'Simulação executada', userId: 'user_001' },
      { id: '10', timestamp: new Date(Date.now() - 10000).toISOString(), level: 'DEBUG', category: 'MEMÓRIA', message: 'Heap size: 145MB', userId: 'user_001' },
      { id: '11', timestamp: new Date(Date.now() - 5000).toISOString(), level: 'SUCCESS', category: 'EXPORTAÇÃO', message: 'Dados exportados com sucesso', userId: 'user_001' },
      { id: '12', timestamp: new Date().toISOString(), level: 'INFO', category: 'SISTEMA', message: 'Sistema operacional normalmente', userId: 'user_001' },
    ];

    setLogs(initialLogs);
  }, [isAuthenticated]);

  // Auto-scroll para o final
  useEffect(() => {
    if (autoScroll && logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, autoScroll]);

  // Filtrar logs
  const filteredLogs = useMemo(() => {
    let filtered = logs;

    if (filterLevel !== 'ALL') {
      filtered = filtered.filter((log) => log.level === filterLevel);
    }

    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (log) =>
          log.message.toLowerCase().includes(search) ||
          log.category.toLowerCase().includes(search) ||
          log.details?.toLowerCase().includes(search)
      );
    }

    return filtered.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [logs, filterLevel, searchTerm]);

  // Contar logs por nível
  const logCounts = useMemo(() => {
    return {
      ALL: logs.length,
      INFO: logs.filter((l) => l.level === 'INFO').length,
      WARNING: logs.filter((l) => l.level === 'WARNING').length,
      ERROR: logs.filter((l) => l.level === 'ERROR').length,
      SUCCESS: logs.filter((l) => l.level === 'SUCCESS').length,
      DEBUG: logs.filter((l) => l.level === 'DEBUG').length,
    };
  }, [logs]);

  // Limpar logs
  const clearLogs = () => {
    if (confirm('Tem certeza que deseja limpar todos os logs?')) {
      setLogs([]);
    }
  };

  // Copiar logs
  const copyToClipboard = () => {
    const text = filteredLogs.map((log) => `[${log.timestamp}] ${log.level} - ${log.category}: ${log.message}`).join('\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Exportar como TXT
  const exportTXT = () => {
    const text = filteredLogs.map((log) => `[${log.timestamp}] ${log.level} - ${log.category}: ${log.message}${log.details ? `\nDetalhes: ${log.details}` : ''}`).join('\n\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logs-${new Date().toISOString().split('T')[0]}.txt`;
    a.click();
  };

  // Exportar como JSON
  const exportJSON = () => {
    const data = {
      exportDate: new Date().toISOString(),
      totalLogs: filteredLogs.length,
      logs: filteredLogs,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logs-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
  };

  // Exportar como CSV
  const exportCSV = () => {
    const csv = ['Timestamp,Level,Category,Message,Details']
      .concat(filteredLogs.map((log) => `"${log.timestamp}","${log.level}","${log.category}","${log.message}","${log.details || ''}"`))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logs-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  const getLevelColor = (level: string) => {
    switch (level) {
      case 'ERROR':
        return 'text-red-400 bg-red-500/10 border-red-500/20';
      case 'WARNING':
        return 'text-amber-400 bg-amber-500/10 border-amber-500/20';
      case 'SUCCESS':
        return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
      case 'DEBUG':
        return 'text-slate-400 bg-slate-500/10 border-slate-500/20';
      default:
        return 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20';
    }
  };

  const getLevelIcon = (level: string) => {
    switch (level) {
      case 'ERROR':
        return <AlertTriangle className="w-4 h-4" />;
      case 'WARNING':
        return <AlertCircle className="w-4 h-4" />;
      case 'SUCCESS':
        return <CheckCircle className="w-4 h-4" />;
      case 'DEBUG':
        return <Info className="w-4 h-4" />;
      default:
        return <Info className="w-4 h-4" />;
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center">
        <div className="text-cyan-400">Carregando...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white">
      {/* Header */}
      <div className="sticky top-0 z-40 bg-gradient-to-b from-slate-950/95 to-slate-900/80 backdrop-blur border-b border-cyan-500/10">
        <div className="max-w-7xl mx-auto px-4 py-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <button onClick={() => router.back()} className="p-2 hover:bg-slate-800 rounded-lg transition">
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-3xl font-bold text-white">Logs do Sistema</h1>
                <p className="text-sm text-slate-400 mt-1">Histórico completo de eventos e atividades</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={copyToClipboard}
                className="px-4 py-2 bg-blue-500/20 hover:bg-blue-500/30 text-blue-400 border border-blue-500/30 rounded-lg transition flex items-center gap-2"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
              <div className="relative group">
                <button className="px-4 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/30 rounded-lg transition flex items-center gap-2">
                  <Download className="w-4 h-4" />
                  Exportar
                </button>
                <div className="absolute right-0 mt-2 w-48 bg-slate-800 border border-slate-700 rounded-lg shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50">
                  <button onClick={exportTXT} className="w-full text-left px-4 py-2 hover:bg-slate-700 first:rounded-t-lg text-slate-300 hover:text-white transition flex items-center gap-2">
                    <Download className="w-4 h-4" />
                    Exportar como TXT
                  </button>
                  <button onClick={exportJSON} className="w-full text-left px-4 py-2 hover:bg-slate-700 text-slate-300 hover:text-white transition flex items-center gap-2">
                    <Download className="w-4 h-4" />
                    Exportar como JSON
                  </button>
                  <button onClick={exportCSV} className="w-full text-left px-4 py-2 hover:bg-slate-700 last:rounded-b-lg text-slate-300 hover:text-white transition flex items-center gap-2">
                    <Download className="w-4 h-4" />
                    Exportar como CSV
                  </button>
                </div>
              </div>
              <button onClick={clearLogs} className="px-4 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/30 rounded-lg transition flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                Limpar
              </button>
            </div>
          </div>

          {/* Filtros */}
          <div className="flex flex-wrap gap-3 items-center">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-400" />
              <span className="text-sm text-slate-400">Filtro:</span>
            </div>
            {(['ALL', 'INFO', 'WARNING', 'ERROR', 'SUCCESS', 'DEBUG'] as const).map((level) => (
              <button
                key={level}
                onClick={() => setFilterLevel(level)}
                className={`px-3 py-1 rounded-full text-sm transition ${
                  filterLevel === level
                    ? level === 'ERROR'
                      ? 'bg-red-500/30 text-red-300 border border-red-500/50'
                      : level === 'WARNING'
                        ? 'bg-amber-500/30 text-amber-300 border border-amber-500/50'
                        : level === 'SUCCESS'
                          ? 'bg-emerald-500/30 text-emerald-300 border border-emerald-500/50'
                          : level === 'DEBUG'
                            ? 'bg-slate-500/30 text-slate-300 border border-slate-500/50'
                            : 'bg-cyan-500/30 text-cyan-300 border border-cyan-500/50'
                    : 'bg-slate-700/50 text-slate-400 hover:bg-slate-700'
                }`}
              >
                {level} ({logCounts[level]})
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Search */}
        <div className="mb-6">
          <div className="relative">
            <Search className="absolute left-3 top-3 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Procurar nos logs..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-3 bg-slate-800/50 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
            />
          </div>
        </div>

        {/* Estatísticas Rápidas */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
          <StatBox label="Total" value={logCounts.ALL} color="cyan" />
          <StatBox label="Info" value={logCounts.INFO} color="blue" />
          <StatBox label="Sucesso" value={logCounts.SUCCESS} color="emerald" />
          <StatBox label="Aviso" value={logCounts.WARNING} color="amber" />
          <StatBox label="Erro" value={logCounts.ERROR} color="red" />
          <StatBox label="Debug" value={logCounts.DEBUG} color="slate" />
        </div>

        {/* Logs */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700/50 bg-slate-900/50">
            <h2 className="font-semibold">Logs ({filteredLogs.length})</h2>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoScroll}
                onChange={(e) => setAutoScroll(e.target.checked)}
                className="w-4 h-4"
              />
              <span className="text-sm text-slate-400">Auto-scroll</span>
            </label>
          </div>

          <div className="max-h-screen overflow-y-auto">
            {filteredLogs.length > 0 ? (
              <div className="divide-y divide-slate-700/50">
                {filteredLogs.map((log) => (
                  <div key={log.id} className="px-6 py-3 hover:bg-slate-700/20 transition">
                    <div className="flex items-start gap-3">
                      <div className={`mt-1 p-1 rounded ${getLevelColor(log.level)} border flex-shrink-0`}>{getLevelIcon(log.level)}</div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs text-slate-500">{new Date(log.timestamp).toLocaleTimeString('pt-BR')}</span>
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded border ${getLevelColor(log.level)}`}>{log.level}</span>
                          <span className="text-xs text-slate-400 bg-slate-700/50 px-2 py-0.5 rounded">{log.category}</span>
                        </div>
                        <p className="text-sm text-slate-200">{log.message}</p>
                        {log.details && <p className="text-xs text-slate-400 mt-1">Detalhes: {log.details}</p>}
                      </div>
                    </div>
                  </div>
                ))}
                <div ref={logsEndRef} />
              </div>
            ) : (
              <div className="px-6 py-12 text-center text-slate-400">
                <p>Nenhum log encontrado</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatBox({ label, value, color }: { label: string; value: number; color: string }) {
  const bgColor =
    color === 'cyan'
      ? 'bg-cyan-500/10 border-cyan-500/20 text-cyan-400'
      : color === 'blue'
        ? 'bg-blue-500/10 border-blue-500/20 text-blue-400'
        : color === 'emerald'
          ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
          : color === 'amber'
            ? 'bg-amber-500/10 border-amber-500/20 text-amber-400'
            : color === 'red'
              ? 'bg-red-500/10 border-red-500/20 text-red-400'
              : 'bg-slate-500/10 border-slate-500/20 text-slate-400';

  return (
    <div className={`p-3 rounded-lg border ${bgColor}`}>
      <p className="text-xs opacity-75">{label}</p>
      <p className="text-xl font-bold">{value}</p>
    </div>
  );
}
