import { ValidationError } from './types';

/**
 * VALIDADORES DE FORMULÁRIO E DADOS
 */

export class Validator {
  static validateEmail(email: string): ValidationError[] {
    const errors: ValidationError[] = [];

    if (!email) {
      errors.push({ field: 'email', message: 'Email é obrigatório' });
      return errors;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      errors.push({ field: 'email', message: 'Email inválido' });
    }

    return errors;
  }

  static validatePassword(password: string, confirmPassword?: string): ValidationError[] {
    const errors: ValidationError[] = [];

    if (!password) {
      errors.push({ field: 'password', message: 'Senha é obrigatória' });
      return errors;
    }

    if (password.length < 8) {
      errors.push({ field: 'password', message: 'Senha deve ter pelo menos 8 caracteres' });
    }

    if (!/[A-Z]/.test(password)) {
      errors.push({ field: 'password', message: 'Senha deve conter uma letra maiúscula' });
    }

    if (!/[a-z]/.test(password)) {
      errors.push({ field: 'password', message: 'Senha deve conter uma letra minúscula' });
    }

    if (!/[0-9]/.test(password)) {
      errors.push({ field: 'password', message: 'Senha deve conter um número' });
    }

    if (!/[!@#$%^&*]/.test(password)) {
      errors.push({ field: 'password', message: 'Senha deve conter um caractere especial (!@#$%^&*)' });
    }

    if (confirmPassword && password !== confirmPassword) {
      errors.push({ field: 'confirmPassword', message: 'As senhas não coincidem' });
    }

    return errors;
  }

  static validateName(name: string): ValidationError[] {
    const errors: ValidationError[] = [];

    if (!name || !name.trim()) {
      errors.push({ field: 'name', message: 'Nome é obrigatório' });
      return errors;
    }

    if (name.trim().length < 2) {
      errors.push({ field: 'name', message: 'Nome deve ter pelo menos 2 caracteres' });
    }

    if (name.trim().length > 100) {
      errors.push({ field: 'name', message: 'Nome não pode ter mais de 100 caracteres' });
    }

    return errors;
  }

  static validateNumber(
    value: unknown,
    field: string,
    options: { min?: number; max?: number; integer?: boolean } = {}
  ): ValidationError[] {
    const errors: ValidationError[] = [];

    if (value === null || value === undefined || value === '') {
      errors.push({ field, message: `${field} é obrigatório` });
      return errors;
    }

    const num = Number(value);

    if (isNaN(num)) {
      errors.push({ field, message: `${field} deve ser um número` });
      return errors;
    }

    if (options.integer && !Number.isInteger(num)) {
      errors.push({ field, message: `${field} deve ser um número inteiro` });
    }

    if (options.min !== undefined && num < options.min) {
      errors.push({ field, message: `${field} deve ser maior ou igual a ${options.min}` });
    }

    if (options.max !== undefined && num > options.max) {
      errors.push({ field, message: `${field} deve ser menor ou igual a ${options.max}` });
    }

    return errors;
  }

  static validatePosition(data: {
    symbol?: string;
    type?: string;
    entryPrice?: number;
    quantity?: number;
    leverage?: number;
    stopLoss?: number;
    targetPrice?: number;
  }): ValidationError[] {
    const errors: ValidationError[] = [];

    // Symbol
    if (!data.symbol || !data.symbol.trim()) {
      errors.push({ field: 'symbol', message: 'Símbolo é obrigatório' });
    } else if (data.symbol.length > 20) {
      errors.push({ field: 'symbol', message: 'Símbolo deve ter no máximo 20 caracteres' });
    }

    // Type
    if (!data.type) {
      errors.push({ field: 'type', message: 'Tipo de posição é obrigatório' });
    } else if (!['LONG', 'SHORT', 'FUTURES'].includes(data.type)) {
      errors.push({ field: 'type', message: 'Tipo de posição inválido' });
    }

    // Entry Price
    const entryPriceErrors = this.validateNumber(data.entryPrice, 'entryPrice', { min: 0 });
    errors.push(...entryPriceErrors);

    // Quantity
    const quantityErrors = this.validateNumber(data.quantity, 'quantity', { min: 0.01 });
    errors.push(...quantityErrors);

    // Leverage
    if (data.leverage !== undefined) {
      const leverageErrors = this.validateNumber(data.leverage, 'leverage', {
        min: 1,
        max: 100,
      });
      errors.push(...leverageErrors);
    }

    // Stop Loss
    if (data.stopLoss !== undefined) {
      const slErrors = this.validateNumber(data.stopLoss, 'stopLoss', { min: 0 });
      errors.push(...slErrors);

      if (
        data.entryPrice &&
        data.stopLoss &&
        data.type === 'LONG' &&
        data.stopLoss >= data.entryPrice
      ) {
        errors.push({
          field: 'stopLoss',
          message: 'Stop Loss deve ser menor que o preço de entrada (para LONG)',
        });
      }
    }

    // Target Price
    if (data.targetPrice !== undefined) {
      const tpErrors = this.validateNumber(data.targetPrice, 'targetPrice', { min: 0 });
      errors.push(...tpErrors);

      if (
        data.entryPrice &&
        data.targetPrice &&
        data.type === 'LONG' &&
        data.targetPrice <= data.entryPrice
      ) {
        errors.push({
          field: 'targetPrice',
          message: 'Target Price deve ser maior que o preço de entrada (para LONG)',
        });
      }
    }

    return errors;
  }

  static validateAlert(data: {
    symbol?: string;
    type?: string;
    condition?: string;
    targetValue?: number;
  }): ValidationError[] {
    const errors: ValidationError[] = [];

    // Symbol
    if (!data.symbol || !data.symbol.trim()) {
      errors.push({ field: 'symbol', message: 'Símbolo é obrigatório' });
    }

    // Type
    if (!data.type) {
      errors.push({ field: 'type', message: 'Tipo de alerta é obrigatório' });
    } else if (!['PRICE', 'VOLUME', 'TECHNICAL', 'RISK'].includes(data.type)) {
      errors.push({ field: 'type', message: 'Tipo de alerta inválido' });
    }

    // Condition
    if (!data.condition || !data.condition.trim()) {
      errors.push({ field: 'condition', message: 'Condição é obrigatória' });
    }

    // Target Value
    if (data.type === 'PRICE' && !data.targetValue) {
      errors.push({ field: 'targetValue', message: 'Valor alvo é obrigatório para alertas de preço' });
    }

    return errors;
  }

  static validateTelegramToken(token: string): ValidationError[] {
    const errors: ValidationError[] = [];

    if (!token || !token.trim()) {
      errors.push({ field: 'token', message: 'Token do Telegram é obrigatório' });
      return errors;
    }

    // Telegram bot tokens têm formato: 123456789:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefgh
    const tokenRegex = /^\d+:[A-Za-z0-9_-]+$/;
    if (!tokenRegex.test(token)) {
      errors.push({ field: 'token', message: 'Token do Telegram inválido' });
    }

    return errors;
  }

  static hasErrors(errors: ValidationError[]): boolean {
    return errors.length > 0;
  }

  static getErrorsByField(errors: ValidationError[]): Record<string, string[]> {
    const result: Record<string, string[]> = {};

    errors.forEach((error) => {
      if (!result[error.field]) {
        result[error.field] = [];
      }
      result[error.field].push(error.message);
    });

    return result;
  }

  static getFirstError(errors: ValidationError[]): ValidationError | null {
    return errors.length > 0 ? errors[0] : null;
  }
}

/**
 * HELPER FUNCTIONS PARA VALIDAÇÃO EM TEMPO REAL
 */

export function validateEmailReal(email: string): boolean {
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return regex.test(email);
}

export function validatePasswordStrength(password: string): 'weak' | 'medium' | 'strong' {
  let strength = 0;

  if (password.length >= 8) strength++;
  if (/[a-z]/.test(password)) strength++;
  if (/[A-Z]/.test(password)) strength++;
  if (/[0-9]/.test(password)) strength++;
  if (/[!@#$%^&*]/.test(password)) strength++;

  if (strength <= 2) return 'weak';
  if (strength === 3) return 'medium';
  return 'strong';
}

export function validateUrl(url: string): boolean {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

export function validateInteger(value: unknown): value is number {
  return Number.isInteger(value);
}

export function validatePositiveNumber(value: unknown): value is number {
  return typeof value === 'number' && value > 0 && !isNaN(value);
}
