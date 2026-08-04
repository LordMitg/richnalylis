'use client';

import React, { useState, useMemo } from 'react';
import { useApi } from '@/hooks/useApi';
import { Trade, TradeFilter } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatCurrency, formatPercentage, formatDateTime, getPnLColor, cn } from '@/lib/utils';

export default function HistoryPage() {
  const userId = typeof window !== 'undefined' ? localStorage.getItem('userId') : null;
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;

  const [filters, setFilters] = useState<TradeFilter>({
    sortBy: 'date',
    sortOrder: 'desc',
    limit: 50,
  });

  const { data: tradesResponse, isLoading } = useApi<{ trades: Trade[]; total: number }>(
    userId && token ? `/api/trades?limit=${filters.limit}&offset=0` : null
  );

  const trades = tradesResponse?.trades || [];

  const filteredTrades = useMemo(() => {
    let result = [...trades];

    if (filters.symbol) {
      result = result.filter((t) => t.symbol.includes(filters.symbol!.toUpperCase()));
    }

    if (filters.type) {
      result = result.filter((t) => t.type === filters.type);
    }

    if (filters.status) {
      result = result.filter((t) => t.status === filters.status);
    }

    return result;
  }, [trades, filters]);

  const stats = {
    total: filteredTrades.length,
    closed: filteredTrades.filter((t) => t.status === 'CLOSED').length,
    totalPnL: filteredTrades.reduce((sum, t) => sum + (t.pnl || 0), 0),
    winRate:
      filteredTrades.length > 0
        ? (filteredTrades.filter((t) => (t.pnl || 0) > 0).length / filteredTrades.length) * 100
        : 0,
    averagePnL:
      filteredTrades.length > 0
        ? filteredTrades.reduce((sum, t) => sum + (t.pnl || 0), 0) / filteredTrades.length
        : 0,
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <div className="border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <h1 className="text-3xl font-bold text-slate-900">Histórico de Trades</h1>
          <p className="text-slate-600 mt-1">Visualize todas suas operações realizadas</p>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="space-y-8">
          {/* Stats */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-slate-600">Total</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-slate-900">{stats.total}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-slate-600">Fechados</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-slate-900">{stats.closed}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-slate-600">P&L Total</CardTitle>
              </CardHeader>
              <CardContent>
                <div className={`text-3xl font-bold ${stats.totalPnL >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {formatCurrency(stats.totalPnL)}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-slate-600">Taxa Vitória</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-slate-900">{formatPercentage(stats.winRate)}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-slate-600">P&L Médio</CardTitle>
              </CardHeader>
              <CardContent>
                <div className={`text-3xl font-bold ${stats.averagePnL >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {formatCurrency(stats.averagePnL)}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Filters */}
          <Card>
            <CardHeader>
              <CardTitle>Filtros</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Input
                  label="Símbolo"
                  placeholder="BTC, ETH, ..."
                  value={filters.symbol || ''}
                  onChange={(e) => setFilters({ ...filters, symbol: e.target.value })}
                />

                <div>
                  <label className="text-sm font-medium text-slate-700">Tipo</label>
                  <select
                    value={filters.type || ''}
                    onChange={(e) => setFilters({ ...filters, type: e.target.value as 'BUY' | 'SELL' })}
                    className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                  >
                    <option value="">Todos</option>
                    <option value="BUY">Buy</option>
                    <option value="SELL">Sell</option>
                  </select>
                </div>

                <div>
                  <label className="text-sm font-medium text-slate-700">Status</label>
                  <select
                    value={filters.status || ''}
                    onChange={(e) =>
                      setFilters({ ...filters, status: e.target.value as 'OPEN' | 'CLOSED' | 'PENDING' })
                    }
                    className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                  >
                    <option value="">Todos</option>
                    <option value="OPEN">Aberto</option>
                    <option value="CLOSED">Fechado</option>
                    <option value="PENDING">Pendente</option>
                  </select>
                </div>

                <div>
                  <label className="text-sm font-medium text-slate-700">Ordenar</label>
                  <select
                    value={filters.sortBy || 'date'}
                    onChange={(e) => setFilters({ ...filters, sortBy: e.target.value as 'date' | 'pnl' })}
                    className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                  >
                    <option value="date">Data</option>
                    <option value="pnl">P&L</option>
                  </select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Trades Table */}
          <Card>
            <CardHeader>
              <CardTitle>Trades ({filteredTrades.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-16 bg-slate-200 rounded animate-pulse" />
                  ))}
                </div>
              ) : filteredTrades.length === 0 ? (
                <div className="text-center py-12">
                  <p className="text-slate-500">Nenhum trade encontrado</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-slate-200">
                        <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">Símbolo</th>
                        <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">Tipo</th>
                        <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">Quantidade</th>
                        <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">Entrada</th>
                        <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">Saída</th>
                        <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">P&L</th>
                        <th className="text-left py-3 px-4 text-sm font-semibold text-slate-900">Data</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTrades.map((trade) => {
                        const pnlColor = getPnLColor(trade.pnl || 0);
                        return (
                          <tr key={trade.id} className="border-b border-slate-200 hover:bg-slate-50">
                            <td className="py-3 px-4 font-semibold text-slate-900">{trade.symbol}</td>
                            <td className="py-3 px-4">
                              <span
                                className={cn(
                                  'px-2 py-1 rounded text-xs font-medium',
                                  trade.type === 'BUY'
                                    ? 'bg-green-50 text-green-700'
                                    : 'bg-red-50 text-red-700'
                                )}
                              >
                                {trade.type}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-600">{trade.quantity}</td>
                            <td className="py-3 px-4 text-slate-600">{formatCurrency(trade.entryPrice)}</td>
                            <td className="py-3 px-4 text-slate-600">
                              {trade.exitPrice ? formatCurrency(trade.exitPrice) : '—'}
                            </td>
                            <td className={cn('py-3 px-4 font-semibold', pnlColor)}>
                              {trade.pnl ? formatCurrency(trade.pnl) : '—'}
                            </td>
                            <td className="py-3 px-4 text-sm text-slate-600">
                              {formatDateTime(trade.openedAt)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
