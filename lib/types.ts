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
// MERCADO BINÁRIO 0–1 (POLYMARKET / TEMPERATURA)
// ============================================================================

/**
 * Tudo desta seção existe porque o instrumento real deste bot **não é** um ativo
 * de preço livre, e os tipos acima (`Position`, `Portfolio`, `Trade`) descrevem
 * exatamente isso: preço sem teto, alavancagem, LONG/SHORT, stop loss.
 *
 * Um contrato de faixa de temperatura na Polymarket é diferente em cinco pontos
 * que mudam a matemática inteira:
 *
 *  1. **O preço É a probabilidade.** Vive em [0, 1] e nada mais. "Subiu 3%" não
 *     tem significado; "passou de 0.34 para 0.37" significa que o mercado
 *     passou a atribuir 3 pontos percentuais a mais de chance ao evento.
 *  2. **Resolve em 0 ou 1, num horário conhecido.** Não existe "segurar até
 *     recuperar": ou o termômetro caiu na faixa, ou não caiu.
 *  3. **A perda máxima é o desembolso, e ela é atingível em cheio.** Comprar 500
 *     contratos a 0.30 custa 150 e perde 150 inteiros se errar. Não há 1% de
 *     perda parcial como em cripto — é isso que exige Kelly fracionário.
 *  4. **Não há alavancagem.** Você paga 100% adiantado. `leverage` e `margin` não
 *     existem aqui, e mantê-los levaria a cálculos de retorno silenciosamente
 *     errados (retorno sobre margem, quando a margem é o valor total).
 *  5. **Stop loss é opcional e frequentemente impossível.** Sem bid no livro não
 *     existe saída — por isso a microestrutura decide antes da entrada, não
 *     depois.
 *
 * Os tipos de cripto ficam no arquivo porque as telas de histórico e analytics
 * ainda os consomem. Mas o motor de decisão e a execução usam **só** os tipos
 * abaixo — nenhuma posição de temperatura passa pelo modelo alavancado.
 */

export type TemperatureUnitCode = 'C' | 'F';

/**
 * Estado de uma posição binária.
 *
 * `RESOLVED` é distinto de `CLOSED` de propósito: fechar é vender para outro
 * apostador antes do fim, resolver é o contrato liquidar em 1 ou 0. As duas
 * coisas têm causas diferentes e precisam ser distinguíveis na auditoria — uma
 * mede a decisão de sair, a outra mede a qualidade da previsão.
 */
export type MarketPositionStatus = 'OPEN' | 'CLOSED' | 'RESOLVED';

export type MarketOutcome = 'WON' | 'LOST';

/** Uma posição comprada em uma faixa de temperatura. */
export interface TemperaturePosition {
  id: string;

  // ─�� Identidade do contrato ────────────────────────────────────────────────
  eventSlug: string;
  eventTitle: string;
  marketSlug: string;
  conditionId: string;
  /** Token do resultado "Yes" no CLOB — a chave de tudo na execução. */
  tokenId: string;
  cityLabel: string;
  stationId: string;
  stationCode: string;
  /** Fuso da estação: é ele que define quando o dia do mercado acabou. */
  timezone: string;
  /** Dia alvo (`YYYY-MM-DD`) no fuso da estação. */
  targetDate: string;
  unit: TemperatureUnitCode;
  bucketLabel: string;
  /** Limites contínuos da faixa, para conferir contra a máxima observada. */
  lowerBound: number;
  upperBound: number;

  // ── Execução ──────────────────────────────────────────────────────────────
  /** Contratos comprados. */
  shares: number;
  /** Preço médio efetivamente pago (0–1), varrendo o livro. */
  entryPrice: number;
  /** Desembolso: `shares × entryPrice`. É também a perda máxima. */
  cost: number;
  /** Última marca conhecida (0–1). Marcamos no BID: é o que sairia hoje. */
  markPrice: number;
  /** Valor de liquidação corrente: `shares × markPrice`. */
  markValue: number;
  pnl: number;
  pnlPercentage: number;

  // ── Rastro da decisão ─────────────────────────────────────────────────────
  signalId: string;
  /** Probabilidade que o modelo dava à faixa no momento da entrada. */
  modelProbability: number;
  /** Probabilidade implícita no mercado no momento da entrada. */
  marketProbabilityAtEntry: number;
  /** Edge líquido no momento da entrada, em probabilidade absoluta. */
  edgeAtEntry: number;
  confidenceAtEntry: number;
  /** Fração da banca empenhada na entrada. */
  stakeFractionAtEntry: number;
  executionMode: 'PAPER' | 'LIVE';
  /** Identificador da ordem na corretora, quando LIVE. */
  orderId?: string;

  status: MarketPositionStatus;
  outcome?: MarketOutcome;
  openedAt: string;
  updatedAt: string;
  closedAt?: string;
  /** Preço médio de saída (venda antecipada) ou 1/0 na resolução. */
  exitPrice?: number;
  realizedPnl?: number;
  /** Máxima observada usada para justificar a resolução, quando disponível. */
  settlementObservedMax?: number | null;
  notes?: string;
}

/** Carteira do livro binário. Nada aqui é persistido: é sempre recalculado. */
export interface TemperaturePortfolio {
  /** Caixa livre em dólar. */
  cash: number;
  /** Soma dos desembolsos das posições abertas (base de custo). */
  exposureAtCost: number;
  /** Soma do valor de liquidação corrente das posições abertas. */
  markedValue: number;
  /** Patrimônio: caixa + valor de liquidação. É a banca para o Kelly. */
  equity: number;
  unrealizedPnl: number;
  unrealizedPnlPercentage: number;
  /** Resultado já realizado (vendas antecipadas + resoluções). */
  realizedPnl: number;
  openPositions: number;
  /** Exposição como fração do patrimônio. */
  exposureFraction: number;
  /** Maior exposição concentrada em um único evento, em fração da exposição. */
  largestEventConcentration: number;
  /** Perda máxima possível se TODAS as posições abertas resolverem em zero. */
  worstCaseLoss: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  positions: TemperaturePosition[];
  lastUpdated: string;
}

/**
 * Estatísticas do livro binário.
 *
 * As duas linhas que realmente importam para um bot de previsão são o
 * **Brier score** do modelo e o do mercado. Win rate mede acerto; Brier mede
 * calibração — e é ele que responde à única pergunta que decide se existe edge:
 * "minha probabilidade é melhor que a que o mercado cobrava?".
 */
export interface MarketTradeStats {
  totalPositions: number;
  openPositions: number;
  settledPositions: number;
  wins: number;
  losses: number;
  winRate: number;
  totalPnl: number;
  averagePnl: number;
  bestPnl: number;
  worstPnl: number;
  profitFactor: number;
  longestWinStreak: number;
  longestLossStreak: number;
  /** Retorno sobre o capital efetivamente desembolsado nas posições liquidadas. */
  returnOnCost: number;
  /** Brier do modelo: média de `(probabilidade − resultado)²`. Menor é melhor. */
  modelBrierScore: number | null;
  /** Brier do mercado, sobre as MESMAS posições. Comparação direta. */
  marketBrierScore: number | null;
  /**
   * Skill score: `1 − brierModelo / brierMercado`.
   * Positivo = o modelo é mais calibrado que o mercado. Zero ou negativo = não
   * há edge, por bom que o P&L pareça (pode ter sido sorte).
   */
  brierSkillScore: number | null;
}

// ── Sinal do motor de edge ─────────────────────────────────────────────────

/**
 * Sinal produzido pelo motor de edge.
 *
 * Vive aqui, e não em `lib/server/edge-engine.ts`, por um motivo prático: o
 * módulo do motor é `server-only` e importá-lo de um Client Component quebraria
 * o build. Com o tipo neste arquivo, servidor e interface compartilham a mesma
 * definição em vez de manter duas cópias que divergem na primeira mudança.
 */
export type EdgeAction = 'BUY' | 'SKIP';

export interface EdgeSignalForecast {
  mean: number;
  median: number;
  standardDeviation: number;
  p10: number;
  p90: number;
  memberCount: number;
  interModelDisagreement: number;
  biasCorrection: number;
  horizonDays: number;
  models: Array<{ model: string; mean: number; memberCount: number }>;
}

export interface EdgeSignalObservation {
  available: boolean;
  maxSoFar: number | null;
  guaranteedFloor: number | null;
  latest: number | null;
  latestAt: string | null;
  dayProgress: number | null;
  source: string | null;
  deadBucketsExcluded: number;
}

export interface EdgeSignalLiquidity {
  score: number;
  spread: number | null;
  slippage: number;
  bidDepth: number;
  askDepth: number;
  roundTripCost: number;
  hasExit: boolean;
  /**
   * Topo de livro, exposto para a escada de faixas poder mostrar preço de compra
   * e de venda lado a lado.
   *
   * O `executionPrice` do sinal é o preço MÉDIO da varredura no tamanho
   * recomendado, que é o número certo para calcular edge mas o número errado
   * para exibir na escada — ele muda conforme o tamanho e por isso não é
   * comparável entre faixas. O topo de livro é.
   */
  bestBid: number | null;
  bestAsk: number | null;
}

export interface EdgeSignal {
  id: string;
  eventSlug: string;
  eventTitle: string;
  cityLabel: string;
  stationId: string;
  stationCode: string;
  stationName: string;
  targetDate: string;
  unit: TemperatureUnitCode;
  bucketLabel: string;
  /**
   * Limites contínuos da faixa.
   *
   * Existem no sinal para que a escada possa ser ordenada por temperatura. Ordenar
   * pelo rótulo não funciona: `"84° or below"`, `"85-86°"` e `"95° or above"`
   * ordenados como texto embaralham a escada, e uma escada fora de ordem esconde
   * exatamente o que ela existe para mostrar — onde a massa do modelo está em
   * relação ao que o mercado cobra.
   */
  lowerBound: number;
  upperBound: number;
  /** Faixa já impossível: a máxima observada no sensor ultrapassou seu topo. */
  dead: boolean;
  tokenId: string;
  conditionId: string;
  marketSlug: string;
  action: EdgeAction;

  /** Probabilidade do modelo (0–1). */
  modelProbability: number;
  /** Probabilidade implícita no preço (0–1). */
  marketProbability: number;
  /** Preço médio de execução para o tamanho recomendado. */
  executionPrice: number;
  /** Vantagem em pontos de probabilidade, já líquida de custo de execução. */
  edge: number;
  /** Edge bruto antes de descontar custos. */
  grossEdge: number;
  /** Edge relativo ao preço. */
  edgeRatio: number;

  stakeFraction: number;
  recommendedShares: number;
  estimatedCost: number;
  potentialProfit: number;
  /** Perda se errar: o desembolso inteiro. */
  potentialLoss: number;

  confidence: number;
  rawKelly: number;

  liquidity: EdgeSignalLiquidity;
  forecast: EdgeSignalForecast;
  observation: EdgeSignalObservation;

  hoursToClose: number | null;
  /** Motivos de recusa, quando `action === 'SKIP'`. */
  reasons: string[];
  createdAt: string;
}

/** Uma linha da escada de faixas de um evento, como a interface a exibe. */
export interface LadderRow {
  bucketLabel: string;
  lowerBound: number;
  upperBound: number;
  tokenId: string;
  modelProbability: number;
  marketProbability: number;
  bestAsk: number | null;
  bestBid: number | null;
  edge: number;
  /** Faixa já impossível pela máxima observada. */
  dead: boolean;
  /** Existe sinal aprovado para esta faixa na varredura corrente. */
  hasSignal: boolean;
}

/** Escada completa de um evento, com o contexto meteorológico. */
export interface MarketLadder {
  eventSlug: string;
  eventTitle: string;
  cityLabel: string;
  stationCode: string;
  stationName: string;
  targetDate: string;
  unit: TemperatureUnitCode;
  endDate: string | null;
  hoursToClose: number | null;
  totalVolume: number;
  rows: LadderRow[];
  forecast: EdgeSignalForecast | null;
  observation: EdgeSignalObservation | null;
}

/**
 * Situação do trava-LIVE.
 *
 * A interface precisa saber **por que** a execução real está bloqueada, não
 * apenas que está. Um botão desabilitado sem motivo é indistinguível de um bug.
 */
export interface LiveExecutionGate {
  /** Modo pedido nas configurações. */
  requestedMode: 'PAPER' | 'LIVE';
  /** Modo que de fato será usado. Nunca é LIVE quando há bloqueio. */
  effectiveMode: 'PAPER' | 'LIVE';
  allowed: boolean;
  blockers: string[];
}

// ============================================================================
// CAPITAL E EXPOSIÇÃO
// ============================================================================

/**
 * Política de capital escolhida pelo operador.
 *
 * Este bloco existe porque a tela de parâmetros pedia banca e percentual de uso
 * mas gravava tudo em `localStorage`, onde o motor nunca leu — a configuração era
 * decorativa. Aqui os valores ficam no estado do servidor, que é o mesmo lugar de
 * onde a execução tira seus limites.
 */
export interface CapitalPolicy {
  /** Caixa com que a simulação (re)começa. */
  simulationStartingBalance: number;
  /**
   * Percentual da banca que pode ficar exposto ao mesmo tempo (10 a 100).
   *
   * É o botão mais importante da configuração. Banca pequena PRECISA de
   * percentual alto: o mínimo de 5 contratos da Polymarket transforma um teto de
   * exposição pequeno em recusa por tamanho mínimo, e o bot fica parado.
   */
  exposurePercentage: number;
  /**
   * Como o capital real é determinado.
   *
   * `ONCHAIN` lê o saldo da carteira registrada no cofre (leitura pública, sem
   * chave privada). `MANUAL` usa o valor declarado abaixo.
   */
  liveCapitalMode: 'ONCHAIN' | 'MANUAL';
  /** Capital real declarado à mão, quando `liveCapitalMode` é `MANUAL`. */
  liveDeclaredBalance: number | null;
  /** Quando a simulação foi zerada pela última vez. */
  simulationResetAt: string | null;
  updatedAt: string;
}

/** Saldo real lido da carteira da Polymarket. Somente leitura pública. */
export interface PolymarketAccountBalance {
  address: string;
  /** USDC livre na carteira (soma de USDC nativo e USDC.e). */
  cash: number;
  /** Valor de mercado das posições abertas na Polymarket, segundo a data-api. */
  positionsValue: number;
  /** `cash + positionsValue`. É o número que o operador chama de "meu dinheiro". */
  total: number;
  checkedAt: string;
  /** Fontes que responderam, para a interface não afirmar mais do que sabe. */
  sources: { cash: boolean; positions: boolean };
  /** Motivos de leitura parcial ou ausente. */
  warnings: string[];
}

/**
 * Limites de carteira efetivos, derivados da política de capital.
 *
 * Espelha `ExecutionLimits` do servidor. Duplicar a forma aqui é o preço de a
 * interface poder exibir os limites sem importar um módulo `server-only`.
 */
export interface EffectiveExecutionLimits {
  maxConcurrentPositions: number;
  maxTotalExposureFraction: number;
  maxEventExposureFraction: number;
  maxPositionsPerEvent: number;
  minCashReserveFraction: number;
  maxDailyLossFraction: number;
}

/**
 * Recomendação de exposição para uma banca.
 *
 * `coverage` é a métrica que explica por que a recomendação existe: com banca
 * pequena e exposição baixa, o orçamento por evento não paga nem o lote mínimo do
 * mercado, e a maioria dos sinais é recusada por tamanho — não por falta de edge.
 */
export interface ExposureRecommendation {
  /** Percentual recomendado (10 a 100). */
  recommendedPercentage: number;
  /** Fração dos preços operáveis que o orçamento por evento alcança, hoje. */
  currentCoverage: number;
  /** A mesma fração, se o percentual recomendado fosse adotado. */
  recommendedCoverage: number;
  /** Maior preço de contrato que o orçamento por evento paga no lote mínimo. */
  maxAffordablePrice: number;
  /** Orçamento por evento na configuração atual, em dólar. */
  eventBudget: number;
  /** Explicação em linguagem direta, para a interface não precisar inventar. */
  rationale: string;
  /** Alerta quando a exposição escolhida é agressiva para o tamanho da banca. */
  warning: string | null;
}

/** Resposta completa de `/api/v1/capital`. */
export interface CapitalOverview {
  policy: CapitalPolicy;
  executionMode: 'PAPER' | 'LIVE';
  tradingMode: 'MANUAL' | 'AUTOMATIC';
  /** Banca da simulação: caixa + marcação das posições binárias abertas. */
  simulationEquity: number;
  simulationCash: number;
  /** Saldo real, quando houve carteira para consultar. */
  liveBalance: PolymarketAccountBalance | null;
  /** Capital real efetivo considerado pelo dimensionamento. */
  liveCapital: number | null;
  /** Banca que o motor está usando agora, no modo vigente. */
  activeBankroll: number;
  limits: EffectiveExecutionLimits;
  /** Teto de aposta por operação, como fração da banca. */
  maxStakeFraction: number;
  recommendation: ExposureRecommendation;
  gate: LiveExecutionGate;
}

// ============================================================================
// LAÇO AUTÔNOMO DE EXECUÇÃO
// ============================================================================

/**
 * Registro de um ciclo do laço.
 *
 * O que roda sozinho precisa deixar rastro legível: sem isto, "não abriu nenhuma
 * posição hoje" pode significar mercado sem edge ou laço morto há seis horas, e as
 * duas exigem reações opostas do operador.
 */
export interface CycleLogEntry {
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  tradingMode: 'MANUAL' | 'AUTOMATIC';
  executionMode: 'PAPER' | 'LIVE';
  /** Posições liquidadas porque o mercado resolveu. */
  settled: number;
  /** P&L realizado nas liquidações deste ciclo. */
  realizedPnl: number;
  /** Oportunidades encontradas na varredura (0 em MANUAL: não varre). */
  opportunities: number;
  executed: number;
  skipped: number;
  error: string | null;
}

/** Resposta de `/api/v1/scheduler`. */
export interface SchedulerStatus {
  /** O laço está armado. */
  running: boolean;
  /** Um ciclo está em andamento agora. */
  busy: boolean;
  intervalMs: number;
  startedAt: string | null;
  lastRunAt: string | null;
  nextRunAt: string | null;
  cycles: number;
  totalExecuted: number;
  totalSettled: number;
  lastError: string | null;
  history: CycleLogEntry[];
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
