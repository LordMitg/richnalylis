/**
 * Context para gerenciar conexões WebSocket globalmente.
 * Fornece acesso centralizado a múltiplas conexões WebSocket simultâneas.
 */

"use client";

import React, { createContext, useContext, ReactNode, useCallback, useState, useEffect } from "react";
import { useMultipleWebSockets } from "@/hooks/useWebSocket";
import { getLogger } from "@/lib/logger";

const logger = getLogger("WebSocketContext");

export interface WebSocketMessage {
  type: string;
  [key: string]: any;
}

export interface WebSocketContextType {
  isConnected: (key: string) => boolean;
  isConnecting: (key: string) => boolean;
  send: (key: string, message: WebSocketMessage) => void;
  disconnect: (key: string) => void;
  disconnectAll: () => void;
  subscribe: (key: string, callback: (message: WebSocketMessage) => void) => void;
  unsubscribe: (key: string, callback: (message: WebSocketMessage) => void) => void;
  getConnections: () => string[];
}

const WebSocketContext = createContext<WebSocketContextType | undefined>(undefined);

interface WebSocketProviderProps {
  children: ReactNode;
  baseUrl?: string;
  autoConnect?: boolean;
}

/**
 * Provider para WebSocket context.
 * Gerencia múltiplas conexões WebSocket do aplicativo.
 */
export function WebSocketProvider({
  children,
  baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000",
  autoConnect = true,
}: WebSocketProviderProps) {
  const wsBaseUrl = baseUrl.replace("http://", "ws://").replace("https://", "wss://");
  
  // Callbacks para mensagens por conexão
  const subscriptionsRef = React.useRef<Record<string, Set<(msg: WebSocketMessage) => void>>>({});
  
  // Configurações de conexão (será preenchida conforme necessário)
  const [connectionConfigs, setConnectionConfigs] = useState<Record<string, any>>({});

  // Hook para múltiplas conexões
  const multiWs = useMultipleWebSockets(connectionConfigs);

  /**
   * Inicia uma conexão para um tipo de stream.
   */
  const connect = useCallback(
    (key: string, streamType: "sensors" | "portfolio" | "risk" | "trades") => {
      logger.info("Iniciando conexão", { key, streamType });

      const onMessage = (message: WebSocketMessage) => {
        // Dispara callbacks inscritos
        if (subscriptionsRef.current[key]) {
          subscriptionsRef.current[key].forEach((callback) => {
            try {
              callback(message);
            } catch (error) {
              logger.error("Erro ao processar mensagem", { key, error });
            }
          });
        }
      };

      // Cria URL do WebSocket
      const wsUrl = `${wsBaseUrl}/api/v1/ws/${streamType}`;

      // Atualiza configurações
      setConnectionConfigs((prev) => ({
        ...prev,
        [key]: {
          url: wsUrl,
          onMessage,
          autoReconnect: true,
          reconnectDelay: 3000,
          maxReconnectAttempts: 10,
        },
      }));
    },
    [wsBaseUrl]
  );

  /**
   * Subscribe a mensagens de uma conexão.
   */
  const subscribe = useCallback(
    (key: string, callback: (message: WebSocketMessage) => void) => {
      if (!subscriptionsRef.current[key]) {
        subscriptionsRef.current[key] = new Set();
      }
      
      subscriptionsRef.current[key].add(callback);
      
      logger.debug("Callback inscrito", { key });

      return () => {
        unsubscribe(key, callback);
      };
    },
    []
  );

  /**
   * Unsubscribe de mensagens.
   */
  const unsubscribe = useCallback(
    (key: string, callback: (message: WebSocketMessage) => void) => {
      if (subscriptionsRef.current[key]) {
        subscriptionsRef.current[key].delete(callback);
      }
    },
    []
  );

  /**
   * Verifica se conexão está ativa.
   */
  const isConnected = useCallback((key: string) => {
    return multiWs.state[key]?.isConnected ?? false;
  }, [multiWs.state]);

  /**
   * Verifica se está conectando.
   */
  const isConnecting = useCallback((key: string) => {
    return multiWs.state[key]?.isConnecting ?? false;
  }, [multiWs.state]);

  /**
   * Envia mensagem.
   */
  const send = useCallback(
    (key: string, message: WebSocketMessage) => {
      multiWs.send(key, message);
    },
    [multiWs]
  );

  /**
   * Desconecta.
   */
  const disconnect = useCallback(
    (key: string) => {
      multiWs.disconnect(key);
      if (subscriptionsRef.current[key]) {
        subscriptionsRef.current[key].clear();
      }
    },
    [multiWs]
  );

  /**
   * Desconecta tudo.
   */
  const disconnectAll = useCallback(() => {
    multiWs.disconnectAll();
    subscriptionsRef.current = {};
  }, [multiWs]);

  /**
   * Retorna lista de conexões ativas.
   */
  const getConnections = useCallback(() => {
    return Object.keys(multiWs.state).filter((key) => multiWs.state[key]?.isConnected);
  }, [multiWs.state]);

  const value: WebSocketContextType = {
    isConnected,
    isConnecting,
    send,
    disconnect,
    disconnectAll,
    subscribe,
    unsubscribe,
    getConnections,
  };

  // Exponha função de conexão manualmente (não está no context)
  (value as any).connect = connect;

  return (
    <WebSocketContext.Provider value={value}>
      {children}
    </WebSocketContext.Provider>
  );
}

/**
 * Hook para usar WebSocket context.
 */
export function useWebSocketContext() {
  const context = useContext(WebSocketContext);

  if (!context) {
    throw new Error(
      "useWebSocketContext deve ser usado dentro de WebSocketProvider"
    );
  }

  return context;
}

/**
 * Hook para conectar e gerenciar uma conexão WebSocket específica.
 */
export function useWebSocketConnection(
  key: string,
  streamType: "sensors" | "portfolio" | "risk" | "trades"
) {
  const context = useWebSocketContext() as any;
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    if (!isInitialized) {
      context.connect?.(key, streamType);
      setIsInitialized(true);
    }

    return () => {
      // Manter conexão ao desmontar componente (para reutilização)
    };
  }, [key, streamType, isInitialized, context]);

  return {
    isConnected: context.isConnected(key),
    isConnecting: context.isConnecting(key),
    send: (message: WebSocketMessage) => context.send(key, message),
    subscribe: (callback: (message: WebSocketMessage) => void) =>
      context.subscribe(key, callback),
    unsubscribe: (callback: (message: WebSocketMessage) => void) =>
      context.unsubscribe(key, callback),
  };
}
