'use client'

import { useState } from 'react'
import { Menu, LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth-context'
import { useRouter } from 'next/navigation'
import { MetricCard } from '@/components/dashboard/metric-card'
import { ProgressItem } from '@/components/dashboard/progress-item'
import { StatItem } from '@/components/dashboard/stat-item'
import { AchievementItem } from '@/components/dashboard/achievement-item'
import { CapitalPanel } from '@/components/capital/capital-panel'

export default function DashboardPage() {
  const { logout } = useAuth()
  const router = useRouter()
  const [sidebarOpen, setSidebarOpen] = useState(true)

  const menuItems = [
    { label: 'Visão geral', icon: '📊', active: true, action: 'dashboard', section: 'OPERAÇÃO' },
    { label: 'Sinais', icon: '🔔', action: 'signals' },
    { label: 'Posições', icon: '📈', action: 'positions' },
    { label: 'Histórico', icon: '📚', action: 'history' },
    { label: 'Mercados', icon: '🌡️', action: 'mercados' },
    { label: 'Conquistas', icon: '🏆', section: 'PROGRESSO', action: 'achievements' },
    { label: 'Análise Avançada', icon: '🔬', section: 'PESQUISA', action: 'advanced-risk' },
    { label: 'Scanner', icon: '🔍', action: null },
    { label: 'Radar climático', icon: '📡', action: 'radar-climatico' },
    { label: 'Simulador', icon: '⚙️', section: 'ANÁLISE', action: 'simulador' },
    { label: 'Analytics', icon: '📉', action: 'analytics' },
    { label: 'Performance', icon: '⭐', action: 'performance' },
    { label: 'Financeiro', icon: '💰', action: 'financeiro' },
    { label: 'Cidades', icon: '🏙️', section: 'SISTEMA', action: 'cidades' },
    { label: 'Parâmetros', icon: '⚙️', action: 'parametros' },
    { label: 'Segurança', icon: '🔒', action: 'seguranca' },
    { label: 'Logs', icon: '📝', action: 'logs' },
  ]

  const handleLogout = () => {
    logout()
    router.push('/login')
  }

  const handleNavigateToAchievements = () => {
    router.push('/achievements')
  }

  const handleNavigate = (path: string) => {
    router.push(path)
  }

  return (
    <div className="flex h-screen bg-slate-950 text-white">
      {/* Sidebar */}
      <div className={`transition-all duration-300 ${sidebarOpen ? 'w-64' : 'w-20'} bg-gradient-to-b from-slate-900 to-slate-950 border-r border-cyan-900/20 flex flex-col`}>
        {/* Logo */}
        <div className="p-4 border-b border-cyan-900/20 flex items-center justify-between">
          <div className={`flex items-center gap-2 ${!sidebarOpen && 'justify-center w-full'}`}>
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center font-bold text-sm">
              QT
            </div>
            {sidebarOpen && (
              <div>
                <p className="font-bold text-sm">Quant Terminal</p>
                <p className="text-xs text-slate-500">Operando</p>
              </div>
            )}
          </div>
        </div>

        {/* Menu */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {menuItems.map((item, idx) => (
            <div key={idx}>
              {item.section && (
                <div className="text-xs font-semibold text-slate-500 mt-4 mb-2 uppercase tracking-wider px-2">
                  {sidebarOpen ? item.section : ''}
                </div>
              )}
              <button
                onClick={() => {
                  if (item.action) {
                    if (item.action === 'achievements') {
                      handleNavigateToAchievements()
                    } else {
                      handleNavigate(`/${item.action}`)
                    }
                  }
                }}
                disabled={!item.action}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all text-left ${
                  item.active
                    ? 'bg-cyan-500/15 border border-cyan-500/30 text-white'
                    : 'text-slate-400 hover:bg-slate-800/50'
                } ${!item.action && 'opacity-50 cursor-not-allowed'}`}
              >
                <span className="text-lg flex-shrink-0">{item.icon}</span>
                {sidebarOpen && <span className="text-sm truncate">{item.label}</span>}
              </button>
            </div>
          ))}
        </div>

        {/* Logout */}
        <div className="p-3 border-t border-cyan-900/20">
          <Button
            onClick={handleLogout}
            className="w-full justify-center gap-2 bg-red-600/20 hover:bg-red-600/30 border border-red-500/30 text-red-400 text-sm h-9"
          >
            <LogOut size={16} />
            {sidebarOpen && 'Sair'}
          </Button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <div className="bg-slate-900/50 border-b border-cyan-900/20 px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-2 hover:bg-slate-800 rounded-lg transition"
            >
              <Menu size={20} />
            </button>
            <div>
              <h1 className="text-xl font-bold">Quant Terminal</h1>
              <p className="text-xs text-slate-400">Visão geral · Criação do cofre cifrado</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 bg-green-500 rounded-full animate-pulse"></div>
            <span className="text-sm text-green-400 font-medium">OPERANDO</span>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto p-8">
          {/*
            Capital primeiro, e não os cartões de métrica.

            Os números abaixo descrevem desempenho; este bloco descreve quanto
            dinheiro existe e quanto dele pode ser arriscado. É a informação que
            precede qualquer decisão — e a única da tela que vem inteira do
            servidor, com saldo real lido da carteira.
          */}
          <div className="mb-8">
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-semibold">Capital e exposição</h2>
              <a href="/parametros" className="text-xs text-cyan-400 hover:text-cyan-300">
                Configurar modo, banca inicial e reset →
              </a>
            </div>
            <CapitalPanel />
          </div>

          {/* Top Metrics Grid */}
          <div className="grid grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
            <MetricCard
              title="Saldo Livre"
              value="$1,479.74"
              subtitle="Última atualização"
              icon="💰"
              trend="+12.5%"
            />
            <MetricCard
              title="Patrimônio"
              value="$1,561.17"
              subtitle="Posições abertas"
              icon="📈"
              trend="+8.3%"
            />
            <MetricCard
              title="Resultado Líquido"
              value="+$561.17"
              subtitle="RoI 56.12%"
              icon="✅"
              trend="+15.2%"
              positive
            />
            <MetricCard
              title="PNL Realizado"
              value="+$561.17"
              subtitle="11 trades fechados"
              icon="📊"
              trend="+2.1%"
              positive
            />
            <MetricCard
              title="Taxa de Acerto"
              value="27.3%"
              subtitle="Profit Factor: 3.82"
              icon="🎯"
              trend="+3.1%"
            />
            <MetricCard
              title="Exposição Real"
              value="$0.00"
              subtitle="0 posições ativas"
              icon="🔒"
              trend="Neutro"
            />
          </div>

          {/* Main Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
            {/* Left Column - 2 cols */}
            <div className="lg:col-span-2 space-y-8">
              {/* Signals Section */}
              <div className="bg-slate-900/40 border border-cyan-900/20 rounded-lg p-6">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="text-lg font-semibold">Sinais aguardando aprovação</h2>
                    <p className="text-xs text-slate-400 mt-1">Nenhum sinal pendente</p>
                  </div>
                  <div className="text-2xl font-bold text-slate-500">0</div>
                </div>
                <div className="text-center py-12 text-slate-400">
                  <p className="text-sm">O motor publica aqui quando encontrar edge.</p>
                </div>
              </div>

              {/* Metas */}
              <div className="bg-slate-900/40 border border-cyan-900/20 rounded-lg p-6">
                <h2 className="text-lg font-semibold mb-6">Metas de resultado</h2>
                <div className="space-y-5">
                  <ProgressItem label="HOJE" current={594.25} target={20} />
                  <ProgressItem label="SEMANA" current={594.25} target={100} />
                  <ProgressItem label="MÊS" current={561.17} target={400} />
                </div>
              </div>
            </div>

            {/* Right Column - 2 cols */}
            <div className="lg:col-span-2 space-y-8">
              {/* Achievements Section */}
              <div className="bg-gradient-to-br from-slate-900/60 to-slate-950/40 border border-purple-900/30 rounded-lg p-6 cursor-pointer hover:border-purple-900/50 transition-all" onClick={handleNavigateToAchievements}>
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">🏆</span>
                    <div>
                      <h2 className="text-lg font-semibold">Conquistas</h2>
                      <p className="text-xs text-slate-400">1 de 5 desbloqueadas</p>
                    </div>
                  </div>
                  <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-emerald-500 to-green-600 border border-emerald-500/30 flex items-center justify-center">
                    <span className="text-lg font-bold text-white">R$ 745</span>
                  </div>
                </div>
                
                <div className="space-y-3 mb-6">
                  <AchievementItem
                    icon="✓"
                    title="R$ 1.000"
                    description="Primeiro marco de lucro"
                    progress={74}
                    unlocked={true}
                    value="R$ 745.30"
                  />
                  <AchievementItem
                    icon="↑"
                    title="R$ 10.000"
                    description="Escala na arbitragem"
                    progress={7}
                    unlocked={false}
                    value="R$ 745.30"
                  />
                  <AchievementItem
                    icon="◆"
                    title="R$ 100.000"
                    description="Operação solidificada"
                    progress={0}
                    unlocked={false}
                    value="R$ 745.30"
                  />
                </div>

                <p className="text-xs text-slate-500 text-center">Clique para ver todas as 5 conquistas →</p>
              </div>

              {/* Performance Stats */}
              <div className="bg-slate-900/40 border border-cyan-900/20 rounded-lg p-6">
                <h3 className="text-sm font-semibold text-slate-300 mb-6 uppercase tracking-wide">
                  Performance por Tipo
                </h3>
                <div className="space-y-4">
                  <StatItem label="MAX (HIGH)" value="37.5%" trades="8" amount="+$677.61" positive />
                  <StatItem label="MIN (LOW)" value="-0.0%" trades="3" amount="-$116.44" />
                  <StatItem label="PRECIPITAÇÃO" value="0.0%" trades="0" amount="+$0.00" />
                </div>
              </div>

              {/* Info Card */}
              <div className="bg-cyan-500/10 border border-cyan-500/20 rounded-lg p-4">
                <p className="text-xs text-cyan-300 leading-relaxed">
                  Suas credenciais são cifradas com AES256 + scrypt e nunca são armazenadas em plain text.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
