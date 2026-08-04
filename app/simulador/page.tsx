'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, TrendingUp, DollarSign, Percent, Calendar, Zap, AlertCircle, CheckCircle } from 'lucide-react';

export default function SimuladorPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const authCheckedRef = useRef(false);

  // Configurações da simulação
  const [bankroll, setBankroll] = useState(10000);
  const [winRate, setWinRate] = useState(55);
  const [avgWin, setAvgWin] = useState(100);
  const [avgLoss, setAvgLoss] = useState(75);
  const [tradesPerDay, setTradesPerDay] = useState(5);
  const [riskPercentage, setRiskPercentage] = useState(2);
  const [scenarioType, setScenarioType] = useState<'conservative' | 'moderate' | 'aggressive'>('moderate');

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

  // Cálculos da simulação
  const simulation = useMemo(() => {
    const expectedValuePerTrade = (winRate / 100) * avgWin - ((100 - winRate) / 100) * avgLoss;
    const expectedValuePerDay = expectedValuePerTrade * tradesPerDay;
    const expectedValuePerWeek = expectedValuePerDay * 5; // 5 dias de trading
    const expectedValuePerMonth = expectedValuePerWeek * 4.33; // 4.33 semanas por mês
    const expectedValuePerYear = expectedValuePerMonth * 12;

    // Variação por cenário
    let multiplier = 1;
    if (scenarioType === 'conservative') multiplier = 0.7;
    else if (scenarioType === 'aggressive') multiplier = 1.3;

    return {
      expectedValuePerTrade,
      expectedValuePerDay: expectedValuePerDay * multiplier,
      expectedValuePerWeek: expectedValuePerWeek * multiplier,
      expectedValuePerMonth: expectedValuePerMonth * multiplier,
      expectedValuePerYear: expectedValuePerYear * multiplier,
    };
  }, [winRate, avgWin, avgLoss, tradesPerDay, scenarioType]);

  // Projeções de crescimento
  const projections = useMemo(() => {
    const days: Array<{ period: string; value: number; percentage: number }> = [];
    
    let currentValue = bankroll;
    const dailyProfit = simulation.expectedValuePerDay;

    // Dia, Semana, Mês, Trimestre, Semestre, Ano
    const periods = [
      { label: '1 Dia', days: 1 },
      { label: '1 Semana', days: 5 },
      { label: '1 Mês', days: 22 },
      { label: '3 Meses', days: 66 },
      { label: '6 Meses', days: 130 },
      { label: '1 Ano', days: 260 },
    ];

    return periods.map((p) => {
      const profit = dailyProfit * p.days;
      const finalValue = bankroll + profit;
      return {
        period: p.label,
        value: profit,
        finalValue,
        percentage: (profit / bankroll) * 100,
      };
    });
  }, [bankroll, simulation.expectedValuePerDay]);

  // Análise de risco
  const riskAnalysis = useMemo(() => {
    const riskAmount = bankroll * (riskPercentage / 100);
    const requiredWins = Math.ceil(100 / (winRate > 50 ? 100 - winRate : 50));
    const maxDrawdown = (100 - winRate) / 100 * bankroll * 0.3; // Estimativa conservadora
    
    return {
      riskAmount,
      requiredWins,
      maxDrawdown,
      riskReward: avgWin / avgLoss,
    };
  }, [bankroll, riskPercentage, winRate, avgWin, avgLoss]);

  // Aplicar cenários pré-configurados
  const applyScenario = (type: 'conservative' | 'moderate' | 'aggressive') => {
    setScenarioType(type);
    if (type === 'conservative') {
      setWinRate(52);
      setAvgWin(80);
      setAvgLoss(80);
      setTradesPerDay(3);
    } else if (type === 'moderate') {
      setWinRate(55);
      setAvgWin(100);
      setAvgLoss(75);
      setTradesPerDay(5);
    } else {
      setWinRate(58);
      setAvgWin(150);
      setAvgLoss(100);
      setTradesPerDay(8);
    }
  };

  // Exportar simulação
  const exportSimulation = () => {
    const data = {
      exportDate: new Date().toISOString(),
      config: {
        bankroll,
        winRate,
        avgWin,
        avgLoss,
        tradesPerDay,
        riskPercentage,
        scenarioType,
      },
      simulation,
      projections,
      riskAnalysis,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `simulacao-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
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
        <div className="max-w-7xl mx-auto px-4 py-6 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={() => router.back()} className="p-2 hover:bg-slate-800 rounded-lg transition">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-3xl font-bold text-white">Simulador de Ganhos</h1>
              <p className="text-sm text-slate-400 mt-1">Projete seus ganhos com base em seus parâmetros</p>
            </div>
          </div>
          <button onClick={exportSimulation} className="px-4 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/30 rounded-lg transition flex items-center gap-2">
            <Download className="w-4 h-4" />
            Export
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Cenários Rápidos */}
        <div className="mb-8">
          <h2 className="text-lg font-bold mb-4">Cenários Pré-configurados</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              onClick={() => applyScenario('conservative')}
              className={`p-4 rounded-lg border transition ${
                scenarioType === 'conservative'
                  ? 'bg-emerald-500/20 border-emerald-500/30'
                  : 'bg-slate-800/50 border-slate-700 hover:border-slate-600'
              }`}
            >
              <p className="font-semibold">Conservador</p>
              <p className="text-sm text-slate-400 mt-1">Baixo risco, ganhos estáveis</p>
              <p className="text-xs text-slate-500 mt-2">Win Rate: 52% | 3 trades/dia</p>
            </button>
            <button
              onClick={() => applyScenario('moderate')}
              className={`p-4 rounded-lg border transition ${
                scenarioType === 'moderate'
                  ? 'bg-cyan-500/20 border-cyan-500/30'
                  : 'bg-slate-800/50 border-slate-700 hover:border-slate-600'
              }`}
            >
              <p className="font-semibold">Moderado</p>
              <p className="text-sm text-slate-400 mt-1">Risco equilibrado</p>
              <p className="text-xs text-slate-500 mt-2">Win Rate: 55% | 5 trades/dia</p>
            </button>
            <button
              onClick={() => applyScenario('aggressive')}
              className={`p-4 rounded-lg border transition ${
                scenarioType === 'aggressive'
                  ? 'bg-amber-500/20 border-amber-500/30'
                  : 'bg-slate-800/50 border-slate-700 hover:border-slate-600'
              }`}
            >
              <p className="font-semibold">Agressivo</p>
              <p className="text-sm text-slate-400 mt-1">Alto risco, ganhos maiores</p>
              <p className="text-xs text-slate-500 mt-2">Win Rate: 58% | 8 trades/dia</p>
            </button>
          </div>
        </div>

        {/* Configurações */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6 mb-8">
          <h2 className="text-lg font-bold mb-6">Configurações da Simulação</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <InputField
              label="Banca Inicial ($)"
              value={bankroll}
              onChange={(e) => setBankroll(parseFloat(e.target.value) || 0)}
              type="number"
              icon={<DollarSign className="w-4 h-4" />}
            />
            <InputField
              label="Win Rate (%)"
              value={winRate}
              onChange={(e) => setWinRate(parseFloat(e.target.value) || 0)}
              type="number"
              min={0}
              max={100}
              icon={<Percent className="w-4 h-4" />}
            />
            <InputField
              label="Lucro Médio ($)"
              value={avgWin}
              onChange={(e) => setAvgWin(parseFloat(e.target.value) || 0)}
              type="number"
              icon={<TrendingUp className="w-4 h-4" />}
            />
            <InputField
              label="Perda Média ($)"
              value={avgLoss}
              onChange={(e) => setAvgLoss(parseFloat(e.target.value) || 0)}
              type="number"
              icon={<TrendingUp className="w-4 h-4" />}
            />
            <InputField
              label="Trades por Dia"
              value={tradesPerDay}
              onChange={(e) => setTradesPerDay(parseFloat(e.target.value) || 0)}
              type="number"
              min={1}
              icon={<Zap className="w-4 h-4" />}
            />
            <InputField
              label="Risco por Trade (%)"
              value={riskPercentage}
              onChange={(e) => setRiskPercentage(parseFloat(e.target.value) || 0)}
              type="number"
              min={0}
              max={10}
              icon={<AlertCircle className="w-4 h-4" />}
            />
          </div>
        </div>

        {/* Resultados Esperados */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <ResultCard
            label="Ganho por Trade"
            value={`$${simulation.expectedValuePerTrade.toFixed(2)}`}
            color="cyan"
            icon="📊"
          />
          <ResultCard
            label="Ganho por Dia"
            value={`$${simulation.expectedValuePerDay.toFixed(2)}`}
            color="emerald"
            icon="📈"
          />
          <ResultCard
            label="Ganho por Semana"
            value={`$${simulation.expectedValuePerWeek.toFixed(2)}`}
            color="blue"
            icon="📅"
          />
          <ResultCard
            label="Ganho por Mês"
            value={`$${simulation.expectedValuePerMonth.toFixed(2)}`}
            color="purple"
            icon="💰"
          />
        </div>

        {/* Projeções de Crescimento */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6 mb-8">
          <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-cyan-400" />
            Projeções de Crescimento
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700">
                  <th className="text-left p-3 text-slate-400">Período</th>
                  <th className="text-right p-3 text-slate-400">Lucro Esperado</th>
                  <th className="text-right p-3 text-slate-400">Valor Final</th>
                  <th className="text-right p-3 text-slate-400">Crescimento %</th>
                </tr>
              </thead>
              <tbody>
                {projections.map((proj, i) => (
                  <tr key={i} className="border-b border-slate-700/50 hover:bg-slate-700/20">
                    <td className="p-3 font-semibold">{proj.period}</td>
                    <td className={`p-3 text-right font-semibold ${proj.value >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                      ${proj.value.toFixed(2)}
                    </td>
                    <td className="p-3 text-right text-white">${proj.finalValue.toFixed(2)}</td>
                    <td className={`p-3 text-right font-semibold ${proj.percentage >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                      +{proj.percentage.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Análise de Risco */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
            <h3 className="font-bold mb-4 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-amber-400" />
              Análise de Risco
            </h3>
            <div className="space-y-4">
              <div>
                <p className="text-slate-400 text-sm">Valor de Risco por Trade</p>
                <p className="text-2xl font-bold text-amber-400">${riskAnalysis.riskAmount.toFixed(2)}</p>
                <p className="text-xs text-slate-500 mt-1">{riskPercentage}% da banca</p>
              </div>
              <div>
                <p className="text-slate-400 text-sm">Razão Risco/Recompensa</p>
                <p className="text-2xl font-bold text-cyan-400">{riskAnalysis.riskReward.toFixed(2)}</p>
                <p className="text-xs text-slate-500 mt-1">1:{riskAnalysis.riskReward.toFixed(2)}</p>
              </div>
              <div>
                <p className="text-slate-400 text-sm">Drawdown Máximo Estimado</p>
                <p className="text-2xl font-bold text-red-400">${riskAnalysis.maxDrawdown.toFixed(2)}</p>
                <p className="text-xs text-slate-500 mt-1">Até {((riskAnalysis.maxDrawdown / bankroll) * 100).toFixed(1)}% da banca</p>
              </div>
            </div>
          </div>

          <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
            <h3 className="font-bold mb-4 flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-emerald-400" />
              Métricas de Viabilidade
            </h3>
            <div className="space-y-4">
              <ViabilityMetric
                label="Valor em Risco (por Trade)"
                value={`$${riskAnalysis.riskAmount.toFixed(2)}`}
                status={riskAnalysis.riskAmount <= bankroll * 0.05 ? 'good' : 'warning'}
              />
              <ViabilityMetric
                label="Expectativa por Trade"
                value={`$${simulation.expectedValuePerTrade.toFixed(2)}`}
                status={simulation.expectedValuePerTrade > 0 ? 'good' : 'warning'}
              />
              <ViabilityMetric
                label="Win Rate"
                value={`${winRate.toFixed(1)}%`}
                status={winRate >= 55 ? 'good' : winRate >= 50 ? 'neutral' : 'warning'}
              />
            </div>
          </div>
        </div>

        {/* Insights */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-6">
          <h2 className="text-lg font-bold mb-4">Insights da Simulação</h2>
          <div className="space-y-3">
            {simulation.expectedValuePerTrade > 0 ? (
              <InsightItem
                type="positive"
                title="Expectativa Positiva"
                text={`Você espera ganhar $${simulation.expectedValuePerTrade.toFixed(2)} por trade em média. Em ${tradesPerDay} trades/dia, são $${simulation.expectedValuePerDay.toFixed(2)}/dia.`}
              />
            ) : (
              <InsightItem
                type="negative"
                title="Expectativa Negativa"
                text={`Seu sistema tem expectativa negativa. Revise seu win rate ou relação risco/recompensa.`}
              />
            )}

            {winRate >= 60 && (
              <InsightItem
                type="positive"
                title="Win Rate Excelente"
                text={`Com ${winRate}% de win rate, você tem uma estratégia sólida. Mantenha a disciplina.`}
              />
            )}

            {riskAnalysis.maxDrawdown < bankroll * 0.2 && (
              <InsightItem
                type="positive"
                title="Risco Controlado"
                text={`Seu drawdown máximo estimado é de ${((riskAnalysis.maxDrawdown / bankroll) * 100).toFixed(1)}%. Você terá condições de suportar períodos ruins.`}
              />
            )}

            {projections[5].percentage > 100 && (
              <InsightItem
                type="positive"
                title="Crescimento Exponencial"
                text={`Em 1 ano, sua banca pode crescer em ${projections[5].percentage.toFixed(0)}%. Isso chegaria a $${projections[5].finalValue.toFixed(2)}.`}
              />
            )}

            {winRate < 50 && (
              <InsightItem
                type="warning"
                title="Win Rate Abaixo de 50%"
                text={`Com win rate abaixo de 50%, seu sistema está perdendo dinheiro. Isso não é viável a longo prazo.`}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function InputField({
  label,
  value,
  onChange,
  type = 'text',
  min,
  max,
  icon,
}: {
  label: string;
  value: number;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  type?: string;
  min?: number;
  max?: number;
  icon?: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-sm text-slate-400 mb-2">{label}</label>
      <div className="relative">
        <input
          type={type}
          value={value}
          onChange={onChange}
          min={min}
          max={max}
          className="w-full px-3 py-2 pl-8 bg-slate-700/50 border border-slate-600 rounded-lg text-white placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
        />
        {icon && <span className="absolute left-2.5 top-2.5 text-slate-400">{icon}</span>}
      </div>
    </div>
  );
}

function ResultCard({ label, value, color, icon }: { label: string; value: string; color: string; icon: string }) {
  const bgColor = color === 'cyan' ? 'bg-cyan-500/10 border-cyan-500/20' : 
                  color === 'emerald' ? 'bg-emerald-500/10 border-emerald-500/20' :
                  color === 'blue' ? 'bg-blue-500/10 border-blue-500/20' :
                  'bg-purple-500/10 border-purple-500/20';
  
  const textColor = color === 'cyan' ? 'text-cyan-400' : 
                   color === 'emerald' ? 'text-emerald-400' :
                   color === 'blue' ? 'text-blue-400' :
                   'text-purple-400';

  return (
    <div className={`p-4 rounded-lg border ${bgColor}`}>
      <div className="flex items-center gap-2 mb-2">
        <span className="text-lg">{icon}</span>
        <p className="text-xs text-slate-400">{label}</p>
      </div>
      <p className={`text-2xl font-bold ${textColor}`}>{value}</p>
    </div>
  );
}

function ViabilityMetric({ label, value, status }: { label: string; value: string; status: 'good' | 'neutral' | 'warning' }) {
  const textColor = status === 'good' ? 'text-emerald-400' : status === 'neutral' ? 'text-cyan-400' : 'text-amber-400';
  const icon = status === 'good' ? '✓' : status === 'neutral' ? '≈' : '⚠️';

  return (
    <div className="flex items-center justify-between p-3 bg-slate-700/30 rounded-lg">
      <div>
        <p className="text-sm text-slate-400">{label}</p>
      </div>
      <div className="flex items-center gap-2">
        <p className={`font-semibold ${textColor}`}>{value}</p>
        <span className={textColor}>{icon}</span>
      </div>
    </div>
  );
}

function InsightItem({ type, title, text }: { type: 'positive' | 'negative' | 'warning'; title: string; text: string }) {
  const colors = {
    positive: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400',
    negative: 'bg-red-500/10 border-red-500/30 text-red-400',
    warning: 'bg-amber-500/10 border-amber-500/30 text-amber-400',
  };

  const icons = {
    positive: '✓',
    negative: '✗',
    warning: '⚠️',
  };

  return (
    <div className={`${colors[type]} border rounded-lg p-3 text-sm flex items-start gap-2`}>
      <span className="text-base mt-0.5">{icons[type]}</span>
      <div>
        <p className="font-semibold">{title}</p>
        <p className="text-xs mt-1 opacity-90">{text}</p>
      </div>
    </div>
  );
}
