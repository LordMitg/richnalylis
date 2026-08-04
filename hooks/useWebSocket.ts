/**
 * Hook para gerenciar conexões WebSocket com reconexão automática.
 * Fornece interface simples para subscribe/unsubscribe a eventos em tempo real.
 */

import { useEffect, useRef, useCallback, useState } from "react";
import { getLogger } from "@/lib/logger";

const logger = getLogger("useWebSocket");

interface WebSocketMessage {
  type: string;
  [key: string]: any;
}

interface UseWebSocketOptions {
  url: string;
  onMessage?: (message: WebSocketMessage) => void;
  onConnect?: () => void;
  onDisconnect?: () => void;
  onError?: (error: Error) => void;
  autoReconnect?: boolean;
  reconnectDelay?: number;
  maxReconnectAttempts?: number;
  heartbeatInterval?: number;
}

interface WebSocketState {
  isConnected: boolean;
  isConnecting: boolean;
  error?: Error;
  reconnectAttempts: number;
}

/**
 * Hook para gerenciar conexão WebSocket com reconexão automática.
 * 
 * @param options Opções de configuração
 * @returns Objeto com estado e métodos de controle
 * 
 * @example
 * const { isConnected, send } = useWebSocket({
 *   url: "ws://localhost:8000/api/v1/ws/portfolio/123",
 *   onMessage: (msg) => console.log(msg),
 *   autoReconnect: true
 * });
 */
export function useWebSocket(options: UseWebSocketOptions) {
  const {
    url,
    onMessage,
    onConnect,
    onDisconnect,
    onError,
    autoReconnect = true,
    reconnectDelay = 3000,
    maxReconnectAttempts = 10,
    heartbeatInterval = 30000,
  } = options;

  const wsRef = useRef<WebSocket | null>(null);
  // O valor inicial é explícito: `useRef<T>()` sem argumento não compila
  // quando `T` não inclui `undefined`.
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | undefined>(undefined);
  const heartbeatTimeoutRef = useRef<NodeJS.Timeout | undefined>(undefined);
  const messageQueueRef = useRef<WebSocketMessage[]>([]);

  const [state, setState] = useState<WebSocketState>({
    isConnected: false,
    isConnecting: false,
    reconnectAttempts: 0,
  });

  /**
   * Envia mensagem via WebSocket.
   * Se não estiver conectado, coloca na fila.
   */
  const send = useCallback((message: WebSocketMessage) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      try {
        wsRef.current.send(JSON.stringify(message));
        logger.debug("Mensagem enviada", { type: message.type });
      } catch (error) {
        logger.error("Erro ao enviar mensagem", { error });
        messageQueueRef.current.push(message);
      }
    } else {
      logger.warn("WebSocket não conectado, mensagem enfileirada");
      messageQueueRef.current.push(message);
    }
  }, []);

  /**
   * Processa fila de mensagens quando reconectado.
   */
  const flushMessageQueue = useCallback(() => {
    while (messageQueueRef.current.length > 0) {
      const message = messageQueueRef.current.shift();
      if (message) {
        send(message);
      }
    }
  }, [send]);

  /**
   * Inicia heartbeat para manter conexão viva.
   */
  const startHeartbeat = useCallback(() => {
    heartbeatTimeoutRef.current = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        logger.debug("Enviando heartbeat");
      }
    }, heartbeatInterval);
  }, [heartbeatInterval]);

  /**
   * Para heartbeat.
   */
  const stopHeartbeat = useCallback(() => {
    if (heartbeatTimeoutRef.current) {
      clearInterval(heartbeatTimeoutRef.current);
    }
  }, []);

  /**
   * Conecta ao WebSocket.
   */
  const connect = useCallback(() => {
    if (wsRef.current || state.isConnecting) {
      return;
    }

    setState((prev) => ({ ...prev, isConnecting: true }));

    try {
      logger.info("Conectando ao WebSocket", { url });
      wsRef.current = new WebSocket(url);

      wsRef.current.onopen = () => {
        logger.info("WebSocket conectado");
        
        setState((prev) => ({
          isConnected: true,
          isConnecting: false,
          reconnectAttempts: 0,
        }));

        // Limpa timeout de reconexão
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
        }

        // Processa fila e inicia heartbeat
        flushMessageQueue();
        startHeartbeat();
        onConnect?.();
      };

      wsRef.current.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as WebSocketMessage;
          onMessage?.(message);
        } catch (error) {
          logger.error("Erro ao parsear mensagem", { error, data: event.data });
        }
      };

      wsRef.current.onerror = (event) => {
        const error = new Error("WebSocket error");
        logger.error("Erro no WebSocket", { error });
        setState((prev) => ({ ...prev, error }));
        onError?.(error);
      };

      wsRef.current.onclose = () => {
        logger.info("WebSocket desconectado");
        
        stopHeartbeat();
        wsRef.current = null;

        setState((prev) => ({
          ...prev,
          isConnected: false,
          isConnecting: false,
        }));

        onDisconnect?.();

        // Tenta reconectar
        if (autoReconnect && state.reconnectAttempts < maxReconnectAttempts) {
          const delay = reconnectDelay * Math.pow(1.5, state.reconnectAttempts);
          
          logger.info("Agendando reconexão", {
            attempts: state.reconnectAttempts + 1,
            delay,
          });

          setState((prev) => ({
            ...prev,
            reconnectAttempts: prev.reconnectAttempts + 1,
          }));

          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, delay);
        }
      };
    } catch (error) {
      logger.error("Erro ao conectar", { error });
      setState((prev) => ({
        ...prev,
        error: error as Error,
        isConnecting: false,
      }));
      onError?.(error as Error);
    }
  }, [
    url,
    state.reconnectAttempts,
    state.isConnecting,
    autoReconnect,
    reconnectDelay,
    maxReconnectAttempts,
    onMessage,
    onConnect,
    onError,
    onDisconnect,
    flushMessageQueue,
    startHeartbeat,
    stopHeartbeat,
  ]);

  /**
   * Desconecta do WebSocket.
   */
  const disconnect = useCallback(() => {
    logger.info("Desconectando WebSocket");

    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }

    stopHeartbeat();

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    setState({
      isConnected: false,
      isConnecting: false,
      reconnectAttempts: 0,
    });
  }, [stopHeartbeat]);

  /**
   * Effect: conecta ao montar, desconecta ao desmontar.
   */
  useEffect(() => {
    connect();

    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  return {
    isConnected: state.isConnected,
    isConnecting: state.isConnecting,
    error: state.error,
    reconnectAttempts: state.reconnectAttempts,
    send,
    connect,
    disconnect,
  };
}

/**
 * Hook para gerenciar múltiplas conexões WebSocket simultaneamente.
 */
interface MultiWebSocketOptions {
  [key: string]: UseWebSocketOptions;
}

interface MultiWebSocketState {
  [key: string]: WebSocketState;
}

export function useMultipleWebSockets(options: MultiWebSocketOptions) {
  const connectionsRef = useRef<Record<string, ReturnType<typeof useWebSocket>>>({});
  const [state, setState] = useState<MultiWebSocketState>({});

  useEffect(() => {
    // Cria conexões para cada URL
    Object.entries(options).forEach(([key, config]) => {
      if (!connectionsRef.current[key]) {
        const ws = useWebSocket({
          ...config,
          onConnect: () => {
            setState((prev) => ({
              ...prev,
              [key]: { isConnected: true, isConnecting: false, reconnectAttempts: 0 },
            }));
            config.onConnect?.();
          },
          onDisconnect: () => {
            setState((prev) => ({
              ...prev,
              [key]: { isConnected: false, isConnecting: false, reconnectAttempts: 0 },
            }));
            config.onDisconnect?.();
          },
        });

        connectionsRef.current[key] = ws;
      }
    });

    return () => {
      // Limpa conexões ao desmontar
      Object.values(connectionsRef.current).forEach((ws) => {
        ws.disconnect();
      });
      connectionsRef.current = {};
    };
  }, []);

  return {
    state,
    send: (key: string, message: WebSocketMessage) => {
      connectionsRef.current[key]?.send(message);
    },
    disconnect: (key: string) => {
      connectionsRef.current[key]?.disconnect();
    },
    disconnectAll: () => {
      Object.values(connectionsRef.current).forEach((ws) => {
        ws.disconnect();
      });
    },
  };
}
