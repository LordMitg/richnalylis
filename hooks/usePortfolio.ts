import { useCallback, useMemo } from 'react';
import { Portfolio, Position, Asset } from '@/lib/types';
import { useApiPolling } from './useApi';
import { useApiMutation } from './useApiMutation';

interface UsePortfolioReturn {
  portfolio: Portfolio | undefined;
  positions: Position[];
  isLoading: boolean;
  error: unknown;
  refetch: () => void;
  getPositionById: (id: string) => Position | undefined;
  getPositionsBySymbol: (symbol: string) => Position[];
  getTotalValue: () => number;
  getTotalPnL: () => number;
  getTotalPnLPercentage: () => number;
  getRiskLevel: () => string;
  getConcentration: () => Record<string, number>;
  updatePosition: (id: string, updates: Partial<Position>) => Promise<Position>;
  closePosition: (id: string) => Promise<void>;
  addPosition: (position: Omit<Position, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Position>;
}

export function usePortfolio(): UsePortfolioReturn {
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
  const userId = typeof window !== 'undefined' ? localStorage.getItem('userId') : null;

  // Buscar portfólio com polling a cada 3 segundos
  const { data: portfolio, error, isLoading, mutate: refetchPortfolio } = useApiPolling<Portfolio>(
    userId && token ? `/api/portfolio/${userId}` : null,
    3000,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: true,
    }
  );

  // Mutation para atualizar posição
  const { mutate: updatePositionMutation } = useApiMutation<Position, Partial<Position>>({
    method: 'PUT',
    throwOnError: false,
  });

  // Mutation para fechar posição
  const { mutate: closePositionMutation } = useApiMutation<void>({
    method: 'DELETE',
    throwOnError: false,
  });

  // Mutation para adicionar posição
  const { mutate: addPositionMutation } = useApiMutation<Position>({
    method: 'POST',
    throwOnError: false,
  });

  // Calcular posições
  const positions = useMemo(() => {
    if (!portfolio) return [];
    return portfolio.positions || [];
  }, [portfolio]);

  // Obter posição por ID
  const getPositionById = useCallback(
    (id: string) => {
      return positions.find((p) => p.id === id);
    },
    [positions]
  );

  // Obter posições por símbolo
  const getPositionsBySymbol = useCallback(
    (symbol: string) => {
      return positions.filter((p) => p.symbol === symbol);
    },
    [positions]
  );

  // Valor total do portfólio
  const getTotalValue = useCallback(() => {
    if (!portfolio) return 0;
    return portfolio.totalBalance;
  }, [portfolio]);

  // PnL total
  const getTotalPnL = useCallback(() => {
    if (!portfolio) return 0;
    return portfolio.totalPnL;
  }, [portfolio]);

  // PnL percentage
  const getTotalPnLPercentage = useCallback(() => {
    if (!portfolio) return 0;
    return portfolio.totalPnLPercentage;
  }, [portfolio]);

  // Nível de risco
  const getRiskLevel = useCallback(() => {
    if (!portfolio) return 'UNKNOWN';
    return portfolio.riskLevel;
  }, [portfolio]);

  // Concentração por ativo
  const getConcentration = useCallback(() => {
    if (!portfolio || positions.length === 0) return {};

    const concentration: Record<string, number> = {};
    const totalValue = getTotalValue();

    positions.forEach((position) => {
      const positionValue = position.currentPrice * position.quantity;
      concentration[position.symbol] = (positionValue / totalValue) * 100;
    });

    return concentration;
  }, [positions, getTotalValue]);

  // Atualizar posição
  const updatePosition = useCallback(
    async (id: string, updates: Partial<Position>) => {
      const result = await updatePositionMutation(
        `/api/portfolio/positions/${id}`,
        updates
      );

      if (result) {
        await refetchPortfolio();
      }

      return result;
    },
    [updatePositionMutation, refetchPortfolio]
  );

  // Fechar posição
  const closePosition = useCallback(
    async (id: string) => {
      await closePositionMutation(`/api/portfolio/positions/${id}`);
      await refetchPortfolio();
    },
    [closePositionMutation, refetchPortfolio]
  );

  // Adicionar posição
  const addPosition = useCallback(
    async (position: Omit<Position, 'id' | 'createdAt' | 'updatedAt'>) => {
      const result = await addPositionMutation('/api/portfolio/positions', position);

      if (result) {
        await refetchPortfolio();
      }

      return result;
    },
    [addPositionMutation, refetchPortfolio]
  );

  return {
    portfolio,
    positions,
    isLoading,
    error,
    refetch: () => refetchPortfolio(),
    getPositionById,
    getPositionsBySymbol,
    getTotalValue,
    getTotalPnL,
    getTotalPnLPercentage,
    getRiskLevel,
    getConcentration,
    updatePosition,
    closePosition,
    addPosition,
  };
}
