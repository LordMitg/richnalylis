'use client'

interface StatItemProps {
  label: string
  value: string
  trades: string
  amount: string
  positive?: boolean
}

export function StatItem({
  label,
  value,
  trades,
  amount,
  positive,
}: StatItemProps) {
  return (
    <div className="flex items-center justify-between py-3 px-4 rounded-lg bg-slate-800/20 border border-slate-700/30 hover:bg-slate-800/40 transition-all">
      <div className="flex-1">
        <p className="text-xs uppercase tracking-wide text-slate-400 font-semibold">{label}</p>
        <p className={`text-lg font-bold ${positive ? 'text-green-400' : 'text-slate-200'}`}>
          {value}
        </p>
        <p className="text-xs text-slate-500 mt-0.5">{trades} trades</p>
      </div>
      <div className={`text-sm font-semibold ${positive ? 'text-green-400' : 'text-slate-400'}`}>
        {amount}
      </div>
    </div>
  )
}
