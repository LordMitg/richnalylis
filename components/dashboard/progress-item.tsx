'use client'

interface ProgressItemProps {
  label: string
  current: number
  target: number
}

export function ProgressItem({ label, current, target }: ProgressItemProps) {
  const percentage = Math.min((current / target) * 100, 100)

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-semibold text-slate-300">{label}</span>
        <span className="text-xs text-slate-400">
          ${current.toFixed(2)} / ${target.toFixed(2)}
        </span>
      </div>
      <div className="w-full h-2 bg-slate-800/50 rounded-full overflow-hidden border border-slate-700/50">
        <div
          className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all"
          style={{ width: `${percentage}%` }}
        ></div>
      </div>
    </div>
  )
}
