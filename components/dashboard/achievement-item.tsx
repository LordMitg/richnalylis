'use client'

interface AchievementItemProps {
  icon: string
  title: string
  description: string
  progress: number
  unlocked: boolean
  value: string
}

export function AchievementItem({
  icon,
  title,
  description,
  progress,
  unlocked,
  value,
}: AchievementItemProps) {
  return (
    <div className={`p-3 rounded-lg border transition-all ${
      unlocked
        ? 'bg-emerald-500/10 border-emerald-500/30'
        : 'bg-slate-800/20 border-slate-700/30'
    }`}>
      <div className="flex items-start gap-3">
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm flex-shrink-0 ${
          unlocked
            ? 'bg-emerald-500/20 text-emerald-400'
            : 'bg-slate-700/50 text-slate-400'
        }`}>
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className={`text-sm font-semibold ${unlocked ? 'text-emerald-400' : 'text-slate-300'}`}>
              {title}
            </p>
            {!unlocked && progress > 0 && (
              <span className="text-xs text-slate-500">{progress}%</span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">{description}</p>
          {!unlocked && progress > 0 && (
            <div className="w-full h-1.5 bg-slate-700/50 rounded-full overflow-hidden mt-2">
              <div
                className="h-full bg-gradient-to-r from-cyan-500 to-blue-500"
                style={{ width: `${progress}%` }}
              ></div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
