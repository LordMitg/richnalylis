'use client';

import React, { useState } from 'react';
import { Alert, AlertEvent } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDate, formatDateTime, getTimeAgo } from '@/lib/utils';

interface AlertsPanelProps {
  alerts: Alert[];
  alertEvents: AlertEvent[];
  isLoading: boolean;
  onCreateAlert?: (alert: Omit<Alert, 'id' | 'createdAt' | 'triggerCount'>) => Promise<void>;
  onDeleteAlert?: (id: string) => Promise<void>;
  onMarkAsRead?: (eventId: string) => Promise<void>;
}

export function AlertsPanel({
  alerts,
  alertEvents,
  isLoading,
  onCreateAlert,
  onDeleteAlert,
  onMarkAsRead,
}: AlertsPanelProps) {
  const [expandedAlert, setExpandedAlert] = useState<string | null>(null);

  const unreadCount = alertEvents.filter((e) => !e.read).length;
  const activeAlertsCount = alerts.filter((a) => a.isActive).length;

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Alertas</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 bg-slate-200 rounded animate-pulse" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Alertas Configurados */}
      <Card className="lg:col-span-2">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Alertas ({activeAlertsCount} ativos)</CardTitle>
            <button
              onClick={() => {
                // Implementar modal de novo alerta
              }}
              className="px-3 py-1.5 bg-slate-900 text-white rounded text-sm font-medium hover:bg-slate-800 transition-colors"
            >
              + Novo Alerta
            </button>
          </div>
        </CardHeader>
        <CardContent>
          {alerts.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-slate-500">Nenhum alerta configurado</p>
              <p className="text-sm text-slate-400">Crie alertas para monitorar seus ativos</p>
            </div>
          ) : (
            <div className="space-y-3">
              {alerts.map((alert) => (
                <div
                  key={alert.id}
                  className="flex items-center justify-between p-3 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{alert.symbol}</span>
                      <span className="text-xs bg-slate-100 text-slate-700 px-2 py-1 rounded">
                        {alert.type}
                      </span>
                      {alert.isActive ? (
                        <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded">
                          🟢 Ativo
                        </span>
                      ) : (
                        <span className="text-xs bg-gray-100 text-gray-700 px-2 py-1 rounded">
                          ⚪ Inativo
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-600 mt-1">{alert.condition}</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Disparado {alert.triggerCount} vez{alert.triggerCount !== 1 ? 'es' : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onDeleteAlert?.(alert.id)}
                      className="px-2 py-1 text-red-600 hover:bg-red-50 rounded text-sm transition-colors"
                    >
                      Deletar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Eventos Recentes */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Eventos Recentes
            {unreadCount > 0 && (
              <span className="ml-2 bg-red-100 text-red-700 text-xs px-2 py-1 rounded">
                {unreadCount} novo{unreadCount !== 1 ? 's' : ''}
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {alertEvents.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-6">Nenhum evento</p>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {alertEvents.slice(0, 5).map((event) => (
                <div
                  key={event.id}
                  onClick={() => onMarkAsRead?.(event.id)}
                  className={`p-2 rounded-lg border cursor-pointer transition-colors ${
                    event.read
                      ? 'border-slate-200 bg-slate-50'
                      : 'border-blue-300 bg-blue-50'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <p className="text-sm font-medium text-slate-900">{event.symbol}</p>
                      <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                        {event.message}
                      </p>
                    </div>
                    {!event.read && (
                      <div className="ml-2 w-2 h-2 rounded-full bg-blue-500 flex-shrink-0 mt-1" />
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    {getTimeAgo(event.timestamp)}
                  </p>
                </div>
              ))}
              {alertEvents.length > 5 && (
                <p className="text-xs text-slate-500 text-center pt-2">
                  +{alertEvents.length - 5} mais eventos
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
