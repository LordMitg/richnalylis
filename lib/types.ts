// ============================================================================
// AUTENTICAÇÃO & SEGURANÇA
// ============================================================================

export interface User {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthResponse {
  user: User;
  tokens: AuthTokens;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  name: string;
}

export interface PasswordChangeRequest {
  currentPassword: string;
  newPassword: string;
}

// ============================================================================
// PORTFOLIO & ASSETS
// ============================================================================

export interface Position {
  id: string;
  symbol: string;
  type: 'LONG' | 'SHORT' | 'FUTURES';
  entryPrice: number;
  currentPrice: number;
  quantity: number;
  leverage?: number;
  riskPercentage: number;
  targetPrice?: number;
  stopLoss?: number;
  createdAt: string;
  updatedAt: string;
  pnl: number;
  pnlPercentage: number;
  status: 'OPEN' | 'CLOSED' | 'PENDING';
}

export interface Portfolio {
  id: string;
  userId: string;
  totalBalance: number;
  availableBalance: number;
  investedBalance: number;
  totalPnL: number;
  totalPnLPercentage: number;
  positions: Position[];
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  lastUpdated: string;
}

export interface Asset {
  id: string;
  symbol: string;
  name: string;
  currentPrice: number;
  change24h: number;
  change24hPercentage: number;
  marketCap?: number;
  volume24h?: number;
  high24h: number;
  low24h: number;
  lastUpdated: string;
}

// ============================================================================
// ALERTAS & SINAIS
// ============================================================================

export interface Alert {
  id: string;
  userId: string;
  symbol: string;
  type: 'PRICE' | 'VOLUME' | 'TECHNICAL' | 'RISK';
  condition: string;
  targetValue?: number;
  isActive: boolean;
  createdAt: string;
  lastTriggered?: string;
  triggerCount: number;
}

export interface AlertEvent {
  id: string;
  alertId: string;
  symbol: string;
  message: string;
  triggeredValue: number;
  timestamp: string;
  read: boolean;
  actionTaken?: boolean;
}

export type SignalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXECUTED' | 'EXPIRED';

export interface TradingSignal {
  id: string;
  symbol: string;
  type: 'BUY' | 'SELL' | 'HOLD';
  strength: number; // 0-100
  confidence: number; // 0-100
  technicalScore: number;
  fundamentalScore: number;
  sentiment: 'BULLISH' | 'NEUTRAL' | 'BEARISH';
  indicators: SignalIndicator[];
  createdAt: string;
  expiresAt: string;
  /** Estado de aprovação no modo manual. */
  status?: SignalStatus;
  /** Preço no momento em que o sinal foi calculado. */
  price?: number;
  /** Níveis operacionais sugeridos, dimensionados por ATR. */
  stopLoss?: number;
  targetPrice?: number;
  riskRewardRatio?: number;
  /** Volatilidade realizada (%), ou null se não houver dados suficientes. */
  volatility?: number | null;
  /** true quando o dado vem do simulador, não de mercado real. */
  simulated?: boolean;
}

export interface SignalIndicator {
  name: string;
  /** 'HOLD' é aceito como sinônimo de 'NEUTRAL' para compatibilidade. */
  signal: 'BUY' | 'SELL' | 'NEUTRAL' | 'HOLD';
  value: number;
}

// ============================================================================
// ANÁLISE & RISCO
// ============================================================================

export interface RiskAnalysis {
  portfolioRisk: number; // 0-100
  concentration: number; // percentual em top 3 ativos
  correlation: number; // correlação média entre posições
  sharpeRatio: number;
  maxDrawdown: number;
  varRisk: number; // Value at Risk
  recommendations: RiskRecommendation[];
  riskScore: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

export interface RiskRecommendation {
  id: string;
  type: 'DIVERSIFICATION' | 'STOP_LOSS' | 'TAKE_PROFIT' | 'POSITION_SIZE' | 'LEVERAGE';
  message: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  symbol?: string;
  suggestedAction?: string;
}

export interface PerformanceMetric {
  date: string;
  balance: number;
  pnl: number;
  pnlPercentage: number;
  riskLevel: number;
  winRate: number;
}

// ============================================================================
// INTEGRAÇÃO TELEGRAM
// ============================================================================

export interface TelegramConfig {
  isConnected: boolean;
  chatId?: string;
  botToken?: string;
  notificationSettings: TelegramNotificationSettings;
}

export interface TelegramNotificationSettings {
  alerts: boolean;
  signals: boolean;
  positions: boolean;
  dailyReport: boolean;
  criticalAlerts: boolean;
}

// ============================================================================
// HISTÓRICO & TRANSAÇÕES
// ============================================================================

export interface Trade {
  id: string;
  userId: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  positionType: 'LONG' | 'SHORT' | 'FUTURES';
  entryPrice: number;
  exitPrice?: number;
  quantity: number;
  leverage?: number;
  pnl?: number;
  pnlPercentage?: number;
  status: 'OPEN' | 'CLOSED' | 'PENDING';
  openedAt: string;
  closedAt?: string;
  notes?: string;
  tags?: string[];
}

export interface TradeFilter {
  symbol?: string;
  type?: 'BUY' | 'SELL';
  status?: 'OPEN' | 'CLOSED' | 'PENDING';
  startDate?: string;
  endDate?: string;
  sortBy?: 'date' | 'pnl' | 'symbol';
  sortOrder?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}

// ============================================================================
// CONFIGURAÇÕES & PREFERÊNCIAS
// ============================================================================

export interface UserSettings {
  id: string;
  userId: string;
  theme: 'light' | 'dark' | 'auto';
  currency: string;
  language: string;
  timeZone: string;
  notifications: NotificationPreferences;
  chartPreferences: ChartPreferences;
  tradingPreferences: TradingPreferences;
}

export interface NotificationPreferences {
  email: boolean;
  telegram: boolean;
  inApp: boolean;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  doNotDisturb: {
    enabled: boolean;
    startTime?: string;
    endTime?: string;
  };
}

export interface ChartPreferences {
  defaultTimeframe: string;
  chartType: 'candlestick' | 'line' | 'area';
  indicators: string[];
  showVolume: boolean;
  showMacd: boolean;
  showBollinger: boolean;
  showRsi: boolean;
}

export interface TradingPreferences {
  defaultLeverage: number;
  defaultRiskPercentage: number;
  autoStopLoss: boolean;
  autoTakeProfit: boolean;
  confirmTrades: boolean;
  enablePaperTrading: boolean;
}

// ============================================================================
// API RESPONSES & UTILITIES
// ============================================================================

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: Record<string, string | string[]>;
  };
  timestamp: string;
  requestId: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export interface ApiError {
  code: string;
  message: string;
  statusCode: number;
  details?: Record<string, string | string[]>;
  timestamp: string;
}

// ============================================================================
// WEBSOCKET
// ============================================================================

export type WebSocketMessageType =
  | 'PORTFOLIO_UPDATE'
  | 'PRICE_UPDATE'
  | 'ALERT_TRIGGERED'
  | 'SIGNAL_GENERATED'
  | 'TRADE_EXECUTED'
  | 'CONNECTION'
  | 'ERROR';

export interface WebSocketMessage {
  type: WebSocketMessageType;
  data: Record<string, unknown>;
  timestamp: string;
}

export interface PriceUpdate {
  symbol: string;
  price: number;
  change: number;
  changePercentage: number;
  volume: number;
  timestamp: string;
}

export interface PortfolioUpdate {
  totalBalance: number;
  totalPnL: number;
  totalPnLPercentage: number;
  positions: Position[];
  timestamp: string;
}

// ============================================================================
// SETUP WIZARD
// ============================================================================

export interface SetupStep {
  id: number;
  title: string;
  description: string;
  completed: boolean;
  required: boolean;
}

export interface SetupWizardData {
  riskProfile: 'conservative' | 'moderate' | 'aggressive' | null;
  tradingExperience: 'beginner' | 'intermediate' | 'advanced' | null;
  initialBalance: number | null;
  primaryAssets: string[];
  telegramConnected: boolean;
  alertsConfigured: boolean;
  completedAt?: string;
}

// ============================================================================
// DASHBOARD DATA
// ============================================================================

export interface DashboardData {
  portfolio: Portfolio;
  topAssets: Asset[];
  recentTrades: Trade[];
  recentAlerts: AlertEvent[];
  trendingSignals: TradingSignal[];
  riskAnalysis: RiskAnalysis;
  performanceChart: PerformanceMetric[];
}

export interface ChartDataPoint {
  timestamp: string;
  value: number;
  secondary?: number;
}

// ============================================================================
// FORM VALIDATION
// ============================================================================

export interface ValidationError {
  field: string;
  message: string;
}

export interface FormState {
  values: Record<string, unknown>;
  errors: ValidationError[];
  touched: Record<string, boolean>;
  isSubmitting: boolean;
  isDirty: boolean;
}
