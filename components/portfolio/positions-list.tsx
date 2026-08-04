'use client';

import React, { useState } from 'react';
import { Position } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrency, formatPercentage, getPnLColor, cn } from '@/lib/utils';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';

interface PositionsListProps {
  positions: Position[];
  isLoading: boolean;
  onPositionClick?: (position: Position) => void;
  onClosePosition?: (positionId: string) => Promise<void>;
}

export function PositionsList({
  positions,
  isLoading,
  onPositionClick,
  onClosePosition,
}: PositionsListProps) {
  const [closingId, setClosingId] = useState<string | null>(null);

  const openPositions = positions.filter((p) => p.status === 'OPEN');
  const closedPositions = positions.filter((p) => p.status === 'CLOSED');
  const pendingPositions = positions.filter((p) => p.status === 'PENDING');

  const handleClosePosition = async (positionId: string) => {
    if (!onClosePosition) return;

    try {
      setClosingId(positionId);
      await onClosePosition(positionId);
    } finally {
      setClosingId(null);
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Posições</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 bg-slate-200 rounded animate-pulse" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (positions.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Posições</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-12">
            <p className="text-slate-500">Nenhuma posição aberta</p>
            <p className="text-sm text-slate-400">Comece criando uma nova posição</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Posições ({positions.length})</CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="open" className="w-full">
          <TabsList>
            <TabsTrigger value="open">
              Abertas ({openPositions.length})
            </TabsTrigger>
            <TabsTrigger value="closed">
              Fechadas ({closedPositions.length})
            </TabsTrigger>
            {pendingPositions.length > 0 && (
              <TabsTrigger value="pending">
                Pendentes ({pendingPositions.length})
              </TabsTrigger>
            )}
          </TabsList>

          {/* Posições Abertas */}
          <TabsContent value="open" className="mt-4">
            <div className="space-y-3">
              {openPositions.map((position) => (
                <PositionCard
                  key={position.id}
                  position={position}
                  isClosing={closingId === position.id}
                  onClosePosition={() => handleClosePosition(position.id)}
                  onClick={() => onPositionClick?.(position)}
                  canClose={true}
                />
              ))}
              {openPositions.length === 0 && (
                <p className="text-slate-500 text-center py-6">Nenhuma posição aberta</p>
              )}
            </div>
          </TabsContent>

          {/* Posições Fechadas */}
          <TabsContent value="closed" className="mt-4">
            <div className="space-y-3">
              {closedPositions.map((position) => (
                <PositionCard
                  key={position.id}
                  position={position}
                  onClick={() => onPositionClick?.(position)}
                  canClose={false}
                />
              ))}
              {closedPositions.length === 0 && (
                <p className="text-slate-500 text-center py-6">Nenhuma posição fechada</p>
              )}
            </div>
          </TabsContent>

          {/* Posições Pendentes */}
          {pendingPositions.length > 0 && (
            <TabsContent value="pending" className="mt-4">
              <div className="space-y-3">
                {pendingPositions.map((position) => (
                  <PositionCard
                    key={position.id}
                    position={position}
                    onClick={() => onPositionClick?.(position)}
                    canClose={false}
                  />
                ))}
              </div>
            </TabsContent>
          )}
        </Tabs>
      </CardContent>
    </Card>
  );
}

interface PositionCardProps {
  position: Position;
  isClosing?: boolean;
  onClosePosition?: () => Promise<void>;
  onClick?: () => void;
  canClose?: boolean;
}

function PositionCard({
  position,
  isClosing = false,
  onClosePosition,
  onClick,
  canClose = false,
}: PositionCardProps) {
  const pnlColor = getPnLColor(position.pnl);
  const statusColors = {
    OPEN: 'bg-blue-50 text-blue-700',
    CLOSED: 'bg-gray-50 text-gray-700',
    PENDING: 'bg-yellow-50 text-yellow-700',
  };

  return (
    <div
      onClick={onClick}
      className="flex items-center justify-between p-4 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer transition-colors"
    >
      <div className="flex-1">
        <div className="flex items-center gap-3">
          <div>
            <h4 className="font-semibold text-slate-900">{position.symbol}</h4>
            <p className="text-sm text-slate-500">
              {position.type} • {position.quantity} unidades
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-6">
        {/* Preços */}
        <div className="text-right">
          <p className="text-sm text-slate-600">
            {formatCurrency(position.entryPrice)} → {formatCurrency(position.currentPrice)}
          </p>
          <p className="text-xs text-slate-500">Entry → Current</p>
        </div>

        {/* P&L */}
        <div className={cn('text-right font-semibold', pnlColor)}>
          <p>{formatCurrency(position.pnl)}</p>
          <p className="text-sm">{formatPercentage(position.pnlPercentage)}</p>
        </div>

        {/* Status */}
        <div className={cn('px-2.5 py-1 rounded text-xs font-medium', statusColors[position.status])}>
          {position.status === 'OPEN' && '🔵 Aberta'}
          {position.status === 'CLOSED' && '⚪ Fechada'}
          {position.status === 'PENDING' && '🟡 Pendente'}
        </div>

        {/* Close Button */}
        {canClose && onClosePosition && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onClosePosition();
            }}
            disabled={isClosing}
            className="px-3 py-1.5 bg-red-50 text-red-700 rounded text-sm font-medium hover:bg-red-100 disabled:opacity-50 transition-colors"
          >
            {isClosing ? 'Fechando...' : 'Fechar'}
          </button>
        )}
      </div>
    </div>
  );
}
