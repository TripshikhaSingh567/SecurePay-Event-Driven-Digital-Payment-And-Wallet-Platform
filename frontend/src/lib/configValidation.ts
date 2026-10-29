/**
 * Validation rules for platform application configurations.
 * Synchronized with com.securepay.common.appconfig.ConfigServiceImpl in the backend.
 */

import { formatINR } from './money';

export interface ConfigKeyDefinition {
  key: string;
  label: string;
  type: 'money_minor' | 'integer' | 'boolean';
  description: string;
  min?: number;
  max?: number;
}

export const SUPPORTED_CONFIG_KEYS: Record<string, ConfigKeyDefinition> = {
  'transfer.max_amount_minor': {
    key: 'transfer.max_amount_minor',
    label: 'Maximum amount per transfer',
    type: 'money_minor',
    description: 'Transfers larger than this cannot be sent.',
    min: 1,
    max: 1_000_000_000_000,
  },
  'transfer.daily_limit_minor': {
    key: 'transfer.daily_limit_minor',
    label: 'Daily transfer limit per user',
    type: 'money_minor',
    description: 'The total amount a customer can send in 24 hours.',
    min: 1,
    max: 1_000_000_000_000,
  },
  'fraud.amount_threshold_minor': {
    key: 'fraud.amount_threshold_minor',
    label: 'Large-transfer review amount',
    type: 'money_minor',
    description: 'Transfers above this amount wait for a review.',
    min: 1,
    max: 1_000_000_000_000,
  },
  'fraud.velocity_count': {
    key: 'fraud.velocity_count',
    label: 'Transfers allowed in 10 minutes before review',
    type: 'integer',
    description: 'Sending more than this many transfers in 10 minutes flags the account.',
    min: 1,
    max: 10_000,
  },
  'fraud.hold_score_threshold': {
    key: 'fraud.hold_score_threshold',
    label: 'Risk level that triggers a review',
    type: 'integer',
    description: 'Transfers with a risk score at or above this number are held.',
    min: 1,
    max: 100,
  },
  'ops.maintenance_mode': {
    key: 'ops.maintenance_mode',
    label: 'Pause payments (maintenance mode)',
    type: 'boolean',
    description: 'Stops new transfers and payments while maintenance is underway.',
  },
};

export type SupportedConfigKey = keyof typeof SUPPORTED_CONFIG_KEYS;
export const SUPPORTED_CONFIG_META = SUPPORTED_CONFIG_KEYS;

export function formatConfigDisplayValue(key: string, value: string): string {
  const def = SUPPORTED_CONFIG_KEYS[key];
  if (!def) return value;
  if (def.type === 'money_minor') {
    const num = Number(value);
    if (!isNaN(num)) {
      return formatINR(num);
    }
  }
  if (def.type === 'boolean') {
    return value === 'true' ? 'Active (payments paused)' : 'Inactive (normal)';
  }
  return value;
}

export function formatAllowedRange(def?: ConfigKeyDefinition): string {
  if (!def) return 'N/A';
  if (def.type === 'boolean') return 'Active | Inactive';
  if (def.type === 'money_minor') {
    const minStr = def.min ? formatINR(def.min) : '₹0.01';
    const maxStr = def.max ? formatINR(def.max) : '₹10,000,000,000.00';
    return `${minStr} to ${maxStr}`;
  }
  if (def.type === 'integer') {
    return `${def.min?.toLocaleString() ?? '0'} to ${def.max?.toLocaleString() ?? '10,000'}`;
  }
  return 'Standard parameter';
}

export interface ValidationResult {
  isValid: boolean;
  error?: string;
  normalizedValue?: string;
}

export function validateConfigValue(key: string, rawValue: string): ValidationResult {
  const definition = SUPPORTED_CONFIG_KEYS[key];
  if (!definition) {
    return {
      isValid: false,
      error: `Unsupported configuration key: '${key}'`,
    };
  }

  if (rawValue === undefined || rawValue === null || rawValue.trim() === '') {
    return {
      isValid: false,
      error: 'Value cannot be empty',
    };
  }

  const trimmed = rawValue.trim();

  switch (definition.type) {
    case 'money_minor': {
      // Must be a positive integer with no decimal points
      if (!/^\d+$/.test(trimmed)) {
        return {
          isValid: false,
          error: 'Must be a positive whole integer (paise)',
        };
      }
      const num = Number(trimmed);
      if (!Number.isSafeInteger(num) || num <= 0) {
        return {
          isValid: false,
          error: 'Amount must be greater than zero',
        };
      }
      if (definition.max && num > definition.max) {
        return {
          isValid: false,
          error: `Amount exceeds maximum allowed limit (${definition.max.toLocaleString()} paise)`,
        };
      }
      return {
        isValid: true,
        normalizedValue: String(num),
      };
    }

    case 'integer': {
      if (!/^\d+$/.test(trimmed)) {
        return {
          isValid: false,
          error: 'Must be a valid integer',
        };
      }
      const intVal = parseInt(trimmed, 10);
      if (isNaN(intVal)) {
        return {
          isValid: false,
          error: 'Must be a valid integer',
        };
      }
      if (definition.min !== undefined && intVal < definition.min) {
        return {
          isValid: false,
          error: `Value must be at least ${definition.min}`,
        };
      }
      if (definition.max !== undefined && intVal > definition.max) {
        return {
          isValid: false,
          error: `Value must not exceed ${definition.max}`,
        };
      }
      return {
        isValid: true,
        normalizedValue: String(intVal),
      };
    }

    case 'boolean': {
      const lower = trimmed.toLowerCase();
      if (lower !== 'true' && lower !== 'false') {
        return {
          isValid: false,
          error: "Must be 'true' or 'false'",
        };
      }
      return {
        isValid: true,
        normalizedValue: lower,
      };
    }

    default:
      return {
        isValid: false,
        error: `Unknown configuration type`,
      };
  }
}
