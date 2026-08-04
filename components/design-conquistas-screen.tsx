/**
 * SISTEMA DE CONQUISTAS - RICHNALYSIS QUANT TERMINAL
 * 
 * Arquivo: achievements-page.tsx
 * Tamanho: 273 linhas
 * Componentes: AchievementsPage + AchievementCard
 * 
 * USAGE:
 * 1. Copie este arquivo para /components/achievements-page.tsx
 * 2. Importe em app-container.tsx
 * 3. Use a navegação para acessar a página
 */

'use client'

import { ChevronLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface AchievementsPageProps {
  onBack: () => void
}

interface Achievement {
  id: number
  rarity: 'common' | 'rare' | 'epic' | 'legendary'
  status: 'Atingido' | 'Próximo' | 'Bloqueado'
  title: string
  description: string
  meta: string
  current?: string
  category: string
  hexGradient: string
  hexIcon: string
}

const achievements: Achievement[] = [
  // TIER 1: INICIANTE
  {
    id: 1,
    rarity: 'common',
    status: 'Atingido',
    title: 'Primeiro Arbítrio',
    description: 'Execute seu primeiro trade com lucro na Polymarket. O caminho do quantitativo começa aqui.',
    meta: '$100 lucro',
    current: '$1,245.30',
    category: 'INICIANTE',
    hexGradient: 'from-emerald-500 to-green-600',
    hexIcon: '✓',
  },
  {
    id: 2,
    rarity: 'common',
    status: 'Atingido',
    title: 'Dupla Vitória',
    description: 'Consiga 2 trades consecutivos com lucro. Consistência é a base.',
    meta: '2 trades',
    current: '24 trades',
    category: 'INICIANTE',
    hexGradient: 'from-emerald-500 to-green-600',
    hexIcon: '✕✓',
  },
  {
    id: 3,
    rarity: 'common',
    status: 'Próximo',
    title: 'Jornada de Mil Reais',
    description: 'Acumule R$1.000 em lucro líquido. Base sólida construída.',
    meta: 'R$1.000',
    current: 'R$745.30',
    category: 'INICIANTE',
    hexGradient: 'from-blue-400 to-cyan-500',
    hexIcon: '↑',
  },

  // TIER 2: ESPECIALISTA
  {
    id: 4,
    rarity: 'rare',
    status: 'Próximo',
    title: 'Mestre da Consistência',
    description: 'Atinja 60%+ de taxa de acerto. Seu sistema está refinado.',
    meta: 'Win Rate 60%',
    current: '45%',
    category: 'ESPECIALISTA',
    hexGradient: 'from-purple-400 to-indigo-500',
    hexIcon: '◆',
  },
  {
    id: 5,
    rarity: 'rare',
    status: 'Bloqueado',
    title: 'Fator de Lucro 2x',
    description: 'Alcance Profit Factor >= 2.0. Lucro é o dobro do prejuízo.',
    meta: 'Profit Factor 2.0',
    current: '1.8x',
    category: 'ESPECIALISTA',
    hexGradient: 'from-purple-400 to-indigo-500',
    hexIcon: '✦',
  },
  {
    id: 6,
    rarity: 'rare',
    status: 'Bloqueado',
    title: 'Velocista de Mercado',
    description: '100 trades em 24 horas. Execução em velocidade Polymarket.',
    meta: '100 trades/dia',
    current: '24 trades/dia',
    category: 'ESPECIALISTA',
    hexGradient: 'from-purple-400 to-indigo-500',
    hexIcon: '⚡',
  },

  // TIER 3: PROFISSIONAL
  {
    id: 7,
    rarity: 'epic',
    status: 'Bloqueado',
    title: 'Diversificador',
    description: 'Operar em 10+ mercados simultaneamente com hedge efetivo.',
    meta: '10 mercados',
    current: '6 mercados',
    category: 'PROFISSIONAL',
    hexGradient: 'from-amber-500 to-orange-600',
    hexIcon: '◈',
  },
  {
    id: 8,
    rarity: 'epic',
    status: 'Bloqueado',
    title: 'Cinco Mil Alcançado',
    description: 'Acumule R$5.000 em lucro. Operação em escala.',
    meta: 'R$5.000',
    current: 'R$745.30',
    category: 'PROFISSIONAL',
    hexGradient: 'from-amber-500 to-orange-600',
    hexIcon: '⭐',
  },
  {
    id: 9,
    rarity: 'epic',
    status: 'Bloqueado',
    title: 'Drawdown Controlado',
    description: 'Manter máximo drawdown < 15%. Disciplina de risco absoluta.',
    meta: 'DD < 15%',
    current: 'DD: 8%',
    category: 'PROFISSIONAL',
    hexGradient: 'from-amber-500 to-orange-600',
    hexIcon: '🛡️',
  },

  // TIER 4: ELITE
  {
    id: 10,
    rarity: 'legendary',
    status: 'Bloqueado',
    title: 'Executor Quantitativo',
    description: '1.000+ trades executados. Seu bot domina a métrica de volume.',
    meta: '1.000 trades',
    current: '127 trades',
    category: 'ELITE',
    hexGradient: 'from-rose-500 to-pink-600',
    hexIcon: '🎯',
  },
  {
    id: 11,
    rarity: 'legendary',
    status: 'Bloqueado',
    title: 'Horizonte de Dez Mil',
    description: 'R$10.000 acumulado. Escala exponencial atingida.',
    meta: 'R$10.000',
    current: 'R$745.30',
    category: 'ELITE',
    hexGradient: 'from-rose-500 to-pink-600',
    hexIcon: '💎',
  },
  {
    id: 12,
    rarity: 'legendary',
    status: 'Bloqueado',
    title: 'Mês Perfeitamente Lucrativo',
    description: '30 dias consecutivos com lucro diário positivo.',
    meta: '30 dias',
    current: '8 dias',
    category: 'ELITE',
    hexGradient: 'from-rose-500 to-pink-600',
    hexIcon: '📈',
  },

  // TIER 5: SUPREMO
  {
    id: 13,
    rarity: 'legendary',
    status: 'Bloqueado',
    title: 'Arbitrador Supremo',
    description: 'R$50.000 em lucro. Você é máquina de arbitragem pura.',
    meta: 'R$50.000',
    current: 'R$745.30',
    category: 'SUPREMO',
    hexGradient: 'from-yellow-400 to-yellow-600',
    hexIcon: '👑',
  },
  {
    id: 14,
    rarity: 'legendary',
    status: 'Bloqueado',
    title: 'Centésimo Milestone',
    description: 'Alcance Profit Factor >= 3.0. Lucro é 3x o prejuízo.',
    meta: 'PF >= 3.0',
    current: '1.8x',
    category: 'SUPREMO',
    hexGradient: 'from-yellow-400 to-yellow-600',
    hexIcon: '∞',
  },
  {
    id: 15,
    rarity: 'legendary',
    status: 'Bloqueado',
    title: 'Lenda Polymarket',
    description: 'R$100.000 acumulado. Você é nome que assusta concorrentes.',
    meta: 'R$100.000',
    current: 'R$745.30',
    category: 'SUPREMO',
    hexGradient: 'from-yellow-400 to-yellow-600',
    hexIcon: '🌟',
  },
]

export function AchievementsPage({ onBack }: AchievementsPageProps) {
  const currentProgress = 745.30
  const targetProgress = 100000
  const progressPercentage = (currentProgress / targetProgress) * 100
  const unlockedCount = achievements.filter(a => a.status === 'Atingido').length
  const totalCount = achievements.length

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="bg-slate-900/50 border-b border-cyan-900/20 px-8 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={onBack}
            className="p-2 hover:bg-slate-800 rounded-lg transition"
          >
            <ChevronLeft size={20} />
          </button>
          <div>
            <h1 className="text-xl font-bold">Conquistas</h1>
            <p className="text-xs text-slate-400">{unlockedCount} de {totalCount} desbloqueadas</p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-8">
        {/* Introduction */}
        <div className="mb-8">
          <p className="text-slate-300 text-sm mb-2">Sua trajetória quantitativa em forma de conquistas</p>
          <p className="text-slate-500 text-xs">Cada marco marca um novo patamar de excelência no seu bot de arbitragem Polymarket. Métricas reais, resultados reais.</p>
        </div>

        {/* Progress Section */}
        <div className="bg-gradient-to-r from-slate-900/40 to-slate-950/40 border border-cyan-900/20 rounded-lg p-6 mb-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold">Lucro Total Acumulado</h2>
              <p className="text-xs text-slate-400 mt-1">Progresso para R$100.000</p>
            </div>
            <span className="text-lg font-bold text-emerald-400">
              R${currentProgress.toFixed(2)} / R$100.000
            </span>
          </div>
          <div className="w-full h-3 bg-slate-800/50 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 via-cyan-500 to-blue-600 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(progressPercentage, 100)}%` }}
            ></div>
          </div>
          <p className="text-xs text-slate-500 mt-3">{progressPercentage.toFixed(2)}% - {unlockedCount}/{totalCount} conquistas desbloqueadas</p>
        </div>

        {/* Category Sections */}
        <div className="space-y-8">
          {['INICIANTE', 'ESPECIALISTA', 'PROFISSIONAL', 'ELITE', 'SUPREMO'].map((category) => {
            const categoryAchievements = achievements.filter(a => a.category === category)
            return (
              <div key={category}>
                <h3 className="text-sm font-bold text-slate-300 uppercase tracking-wider mb-4 flex items-center gap-2">
                  <span className="w-1 h-5 bg-gradient-to-b from-blue-500 to-cyan-500 rounded"></span>
                  {category}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {categoryAchievements.map((achievement) => (
                    <AchievementCard key={achievement.id} achievement={achievement} />
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function AchievementCard({ achievement }: { achievement: Achievement }) {
  const rarityStyles = {
    common: 'from-slate-700 to-slate-800 border-slate-700',
    rare: 'from-blue-700 to-indigo-800 border-blue-600',
    epic: 'from-amber-700 to-orange-800 border-amber-600',
    legendary: 'from-rose-700 to-pink-800 border-rose-600',
  }

  const statusStyles = {
    Atingido: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    Próximo: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    Bloqueado: 'bg-slate-800/30 text-slate-400 border-slate-700/30',
  }

  const rarityLabels = {
    common: 'Comum',
    rare: 'Raro',
    epic: 'Épico',
    legendary: 'Lendário',
  }

  const statusStyle = statusStyles[achievement.status]
  const rarityStyle = rarityStyles[achievement.rarity]
  const progressPercent = achievement.current 
    ? Math.min(
        parseFloat(achievement.current.replace(/[^\d.]/g, '')) / 
        parseFloat(achievement.meta.replace(/[^\d.]/g, '')) * 100,
        100
      )
    : 0

  return (
    <div className={`bg-gradient-to-br ${rarityStyle} border rounded-xl p-6 hover:border-opacity-100 transition-all hover:shadow-lg hover:shadow-slate-900/50`}>
      {/* Header: Rarity + Status */}
      <div className="flex items-start justify-between mb-4">
        <span className="text-xs font-bold uppercase tracking-wide text-slate-300 opacity-75">
          {rarityLabels[achievement.rarity]}
        </span>
        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${statusStyle}`}>
          {achievement.status}
        </span>
      </div>

      {/* Hexagon Icon with Rarity Glow */}
      <div className="flex justify-center mb-6 relative">
        <div className={`absolute inset-0 w-32 h-32 mx-auto bg-gradient-to-br ${achievement.hexGradient} rounded-full blur-2xl opacity-20`}></div>
        <div className="relative w-32 h-32 z-10">
          {/* Hexagon SVG */}
          <svg className="w-full h-full" viewBox="0 0 200 200">
            <defs>
              <linearGradient id={`hex-${achievement.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={achievement.status === 'Bloqueado' ? '#6b7280' : '#0891b2'} />
                <stop offset="100%" stopColor={achievement.status === 'Bloqueado' ? '#4b5563' : '#06b6d4'} />
              </linearGradient>
            </defs>
            <polygon
              points="100,20 170,60 170,140 100,180 30,140 30,60"
              fill={`url(#hex-${achievement.id})`}
              opacity={achievement.status === 'Bloqueado' ? '0.2' : '0.9'}
            />
            <polygon
              points="100,20 170,60 170,140 100,180 30,140 30,60"
              fill="none"
              stroke={achievement.status === 'Bloqueado' ? '#6b7280' : '#06b6d4'}
              strokeWidth="2"
              opacity={achievement.status === 'Bloqueado' ? '0.2' : '0.6'}
            />
          </svg>
          {/* Icon inside hexagon */}
          <div className={`absolute inset-0 flex items-center justify-center text-4xl ${achievement.status === 'Bloqueado' ? 'opacity-40' : ''}`}>
            {achievement.hexIcon}
          </div>
        </div>
      </div>

      {/* Title and Description */}
      <div className="mb-5">
        <h3 className="text-sm font-bold text-white mb-2">{achievement.title}</h3>
        <p className={`text-xs leading-relaxed ${achievement.status === 'Bloqueado' ? 'text-slate-400' : 'text-slate-300'}`}>
          {achievement.description}
        </p>
      </div>

      {/* Progress Bar (if applicable) */}
      {achievement.current && (
        <div className="mb-4 p-3 bg-slate-950/40 rounded-lg">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs text-slate-400 font-semibold">Meta: {achievement.meta}</span>
            <span className={`text-xs font-bold ${achievement.status === 'Atingido' ? 'text-emerald-400' : 'text-cyan-400'}`}>
              {achievement.current}
            </span>
          </div>
          <div className="w-full h-1.5 bg-slate-800/50 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all bg-gradient-to-r ${
                achievement.status === 'Atingido'
                  ? 'from-emerald-500 to-green-400'
                  : 'from-blue-500 to-cyan-400'
              }`}
              style={{ width: `${progressPercent}%` }}
            ></div>
          </div>
        </div>
      )}

      {/* Action Button */}
      <Button
        className={`w-full h-10 rounded-lg font-semibold text-sm transition-all ${
          achievement.status === 'Atingido'
            ? 'bg-emerald-600/40 hover:bg-emerald-600/60 text-emerald-200 border border-emerald-500/40'
            : achievement.status === 'Próximo'
              ? 'bg-blue-600 hover:bg-blue-500 text-white border border-blue-500/40'
              : 'bg-slate-800/50 hover:bg-slate-700/50 text-slate-400 border border-slate-700/30 cursor-not-allowed'
        }`}
        disabled={achievement.status === 'Bloqueado'}
      >
        {achievement.status === 'Atingido'
          ? 'Desbloqueado ✓'
          : achievement.status === 'Próximo'
            ? 'Próxima Meta'
            : 'Bloqueado'}
      </Button>
    </div>
  )
}
