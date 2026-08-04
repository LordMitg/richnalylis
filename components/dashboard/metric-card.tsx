'use client'

interface MetricCardProps {
  title: string
  value: string
  subtitle: string
  icon: string
  trend: string
  positive?: boolean
}

export function MetricCard({
  title,
  value,
  subtitle,
  icon,
  trend,
  positive,
}: MetricCardProps) {
  return (
    <div className="bg-slate-900/40 border border-cyan-900/20 rounded-lg p-4 hover:border-cyan-500/30 transition-all group">
      <div className="flex items-start justify-between mb-3">
        <span className="text-2xl">{icon}</span>
        <span className={`text-xs font-semibold ${positive ? 'text-green-400' : 'text-slate-400'}`}>
          {trend}
        </span>
      </div>
      <div className="text-2xl font-bold mb-1">{value}</div>
      <div className="text-xs text-slate-400">{title}</div>
      <div className="text-xs text-slate-500 mt-2">{subtitle}</div>
    </div>
  )
}
