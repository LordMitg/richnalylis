'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Portfolio } from '@/lib/types';
import { formatCurrency, formatPercentage, getPnLColor, getPnLBgColor, cn } from '@/lib/utils';

interface PortfolioOverviewProps {
  portfolio: Portfolio | undefined;
  isLoading: boolean;
}

export function PortfolioOverview({ portfolio, isLoading }: PortfolioOverviewProps) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <Card key={i}>
            <CardContent className="pt-6">
              <div className="h-24 bg-slate-200 rounded animate-pulse" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (!portfolio) {
    return (
      <Card>
        <CardContent className="pt-6">
          <p className="text-slate-500 text-center">Carregando portfólio...</p>
        </CardContent>
      </Card>
    );
  }

  const pnlColor = getPnLColor(portfolio.totalPnL);
  const pnlBgColor = getPnLBgColor(portfolio.totalPnL);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* Saldo Total */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium text-slate-600">Saldo Total</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold text-slate-900">
            {formatCurrency(portfolio.totalBalance)}
          </div>
          <p className="text-xs text-slate-500 mt-1">Valor total do portfólio</p>
        </CardContent>
      </Card>

      {/* Saldo Investido */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium text-slate-600">Investido</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold text-slate-900">
            {formatCurrency(portfolio.investedBalance)}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {formatPercentage((portfolio.investedBalance / portfolio.totalBalance) * 100)}
          </p>
        </CardContent>
      </Card>

      {/* Saldo Disponível */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium text-slate-600">Disponível</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold text-slate-900">
            {formatCurrency(portfolio.availableBalance)}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {formatPercentage((portfolio.availableBalance / portfolio.totalBalance) * 100)}
          </p>
        </CardContent>
      </Card>

      {/* P&L Total */}
      <Card className={pnlBgColor}>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium text-slate-600">P&L Total</CardTitle>
        </CardHeader>
        <CardContent>
          <div className={cn('text-3xl font-bold', pnlColor)}>
            {formatCurrency(portfolio.totalPnL)}
          </div>
          <p className={cn('text-xs mt-1 font-medium', pnlColor)}>
            {portfolio.totalPnL >= 0 ? '📈' : '📉'} {formatPercentage(portfolio.totalPnLPercentage)}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
