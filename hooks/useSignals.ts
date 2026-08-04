import { useCallback, useMemo } from 'react';
import { TradingSignal } from '@/lib/types';
import { useApiPolling } from './useApi';

interface UseSignalsReturn {
  signals: TradingSignal[];
  isLoading: boolean;
  error: unknown;
  refetch: () => void;
  getSignalsBySymbol: (symbol: string) => TradingSignal[];
  getSignalsByType: (type: 'BUY' | 'SELL' | 'HOLD') => TradingSignal[];
  getSignalsBySentiment: (sentiment: 'BULLISH' | 'NEUTRAL' | 'BEARISH') => TradingSignal[];
  getStrongestSignals: (limit?: number) => TradingSignal[];
  filterByConfidence: (minConfidence: number) => TradingSignal[];
  getSignalStats: () => {
    total: number;
    buy: number;
    sell: number;
    hold: number;
    averageConfidence: number;
    averageStrength: number;
  };
  getSignalQuality: (signal: TradingSignal) => 'EXCELLENT' | 'GOOD' | 'FAIR' | 'POOR';
  isSignalExpired: (signal: TradingSignal) => boolean;
}

export function useSignals(): UseSignalsReturn {
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;

  // Fetch signals com polling a cada 30 segundos
  const { data: signalsData, error, isLoading, mutate: refetchSignals } = useApiPolling<{
    signals: TradingSignal[];
  }>(token ? '/api/signals' : null, 30000, {
    revalidateOnFocus: false,
  });

  const signals = useMemo(() => {
    return signalsData?.signals || [];
  }, [signalsData]);

  // Obter sinais por símbolo
  const getSignalsBySymbol = useCallback(
    (symbol: string) => {
      return signals.filter((s) => s.symbol === symbol);
    },
    [signals]
  );

  // Obter sinais por tipo
  const getSignalsByType = useCallback(
    (type: 'BUY' | 'SELL' | 'HOLD') => {
      return signals.filter((s) => s.type === type);
    },
    [signals]
  );

  // Obter sinais por sentimento
  const getSignalsBySentiment = useCallback(
    (sentiment: 'BULLISH' | 'NEUTRAL' | 'BEARISH') => {
      return signals.filter((s) => s.sentiment === sentiment);
    },
    [signals]
  );

  // Obter sinais mais fortes
  const getStrongestSignals = useCallback(
    (limit = 5) => {
      return [...signals].sort((a, b) => b.strength - a.strength).slice(0, limit);
    },
    [signals]
  );

  // Filtrar por confiança mínima
  const filterByConfidence = useCallback(
    (minConfidence: number) => {
      return signals.filter((s) => s.confidence >= minConfidence);
    },
    [signals]
  );

  // Estatísticas dos sinais
  const getSignalStats = useCallback(() => {
    const stats = {
      total: signals.length,
      buy: 0,
      sell: 0,
      hold: 0,
      averageConfidence: 0,
      averageStrength: 0,
    };

    if (signals.length === 0) return stats;

    let totalConfidence = 0;
    let totalStrength = 0;

    signals.forEach((signal) => {
      if (signal.type === 'BUY') stats.buy++;
      if (signal.type === 'SELL') stats.sell++;
      if (signal.type === 'HOLD') stats.hold++;

      totalConfidence += signal.confidence;
      totalStrength += signal.strength;
    });

    stats.averageConfidence = totalConfidence / signals.length;
    stats.averageStrength = totalStrength / signals.length;

    return stats;
  }, [signals]);

  // Qualidade do sinal
  const getSignalQuality = useCallback((signal: TradingSignal): 'EXCELLENT' | 'GOOD' | 'FAIR' | 'POOR' => {
    const combinedScore = (signal.confidence + signal.strength) / 2;

    if (combinedScore >= 80) return 'EXCELLENT';
    if (combinedScore >= 60) return 'GOOD';
    if (combinedScore >= 40) return 'FAIR';
    return 'POOR';
  }, []);

  // Verificar se sinal expirou
  const isSignalExpired = useCallback((signal: TradingSignal) => {
    const now = new Date();
    const expiresAt = new Date(signal.expiresAt);
    return now > expiresAt;
  }, []);

  return {
    signals,
    isLoading,
    error,
    refetch: () => refetchSignals(),
    getSignalsBySymbol,
    getSignalsByType,
    getSignalsBySentiment,
    getStrongestSignals,
    filterByConfidence,
    getSignalStats,
    getSignalQuality,
    isSignalExpired,
  };
}
