'use client'

import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { ArrowLeft } from 'lucide-react'

export default function AchievementsPage() {
  const router = useRouter()

  const achievements = [
    {
      icon: '✓',
      title: 'R$ 1.000',
      description: 'Primeiro marco de lucro',
      rarity: 'comum',
      unlocked: true,
    },
    {
      icon: '↑',
      title: 'R$ 10.000',
      description: 'Escala na arbitragem',
      rarity: 'raro',
      unlocked: false,
    },
    {
      icon: '◆',
      title: 'R$ 100.000',
      description: 'Operação solidificada',
      rarity: 'épico',
      unlocked: false,
    },
    {
      icon: '★',
      title: 'R$ 500.000',
      description: 'Lendário trader',
      rarity: 'lendário',
      unlocked: false,
    },
    {
      icon: '◆◆',
      title: 'R$ 1.000.000',
      description: 'Supremo quantitativista',
      rarity: 'supremo',
      unlocked: false,
    },
  ]

  const rarityColors: Record<string, { bg: string; border: string; text: string }> = {
    comum: { bg: 'bg-cyan-500/10', border: 'border-cyan-500/30', text: 'text-cyan-400' },
    raro: { bg: 'bg-blue-500/10', border: 'border-blue-500/30', text: 'text-blue-400' },
    épico: { bg: 'bg-orange-500/10', border: 'border-orange-500/30', text: 'text-orange-400' },
    lendário: { bg: 'bg-rose-500/10', border: 'border-rose-500/30', text: 'text-rose-400' },
    supremo: { bg: 'bg-purple-500/10', border: 'border-purple-500/30', text: 'text-purple-400' },
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 to-slate-900 p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-center gap-4 mb-12">
          <Button
            onClick={() => router.back()}
            className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 h-10 w-10 p-0"
          >
            <ArrowLeft size={18} />
          </Button>
          <div>
            <h1 className="text-4xl font-bold text-white">Conquistas</h1>
            <p className="text-slate-400 mt-1">1 de 5 desbloqueadas • 20% de progresso</p>
          </div>
        </div>

        {/* Achievements Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {achievements.map((achievement, idx) => {
            const colors = rarityColors[achievement.rarity]
            return (
              <div
                key={idx}
                className={`${colors.bg} ${colors.border} border rounded-xl p-6 transition-all hover:border-opacity-50 ${
                  achievement.unlocked ? 'shadow-lg shadow-cyan-500/20' : 'opacity-60'
                }`}
              >
                {/* Icon */}
                <div
                  className={`w-16 h-16 rounded-lg flex items-center justify-center text-3xl font-bold mb-4 ${colors.bg} ${colors.border} border`}
                >
                  {achievement.icon}
                </div>

                {/* Content */}
                <h3 className={`text-lg font-bold ${colors.text} mb-1`}>
                  {achievement.title}
                </h3>
                <p className="text-slate-400 text-sm mb-4">{achievement.description}</p>

                {/* Rarity Badge */}
                <div className="flex items-center justify-between">
                  <span className={`text-xs uppercase font-semibold px-3 py-1 rounded-full ${colors.bg} ${colors.border} border ${colors.text}`}>
                    {achievement.rarity}
                  </span>
                  {achievement.unlocked && (
                    <span className="text-emerald-400 text-xs font-semibold">✓ Desbloqueada</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {/* Info Card */}
        <div className="mt-12 bg-cyan-500/10 border border-cyan-500/20 rounded-lg p-6">
          <p className="text-cyan-300 text-sm leading-relaxed">
            As conquistas medem seu progresso no trading quantitativo. Cada marco representa um nível de lucro alcançado.
            Desbloqueie todas para se tornar um supremo quantitativista.
          </p>
        </div>
      </div>
    </div>
  )
}
