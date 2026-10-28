/**
 * Validation rules for platform application configurations.
 * Synchronized with com.securepay.common.appconfig.ConfigServiceImpl in the backend.
 */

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
    label: 'Max Transfer Amount',
    type: 'money_minor',
    description: 'Maximum wallet transfer amount in minor units (paise)',
    min: 1,
    max: 1_000_000_000_000,
  },
  'transfer.daily_limit_minor': {
    key: 'transfer.daily_limit_minor',
    label: 'Daily Transfer Limit',
    type: 'money_minor',
    description: 'Cumulative daily transfer limit in minor units (paise)',
    min: 1,
    max: 1_000_000_000_000,
  },
  'fraud.amount_threshold_minor': {
    key: 'fraud.amount_threshold_minor',
    label: 'Fraud Amount Threshold',
    type: 'money_minor',
    description: 'Transfer amount threshold that triggers high-risk fraud review (paise)',
    min: 1,
    max: 1_000_000_000_000,
  },
  'fraud.velocity_count': {
    key: 'fraud.velocity_count',
    label: 'Fraud Velocity Count',
    type: 'integer',
    description: 'Maximum transfers in window before velocity trigger',
    min: 1,
    max: 10_000,
  },
  'fraud.hold_score_threshold': {
    key: 'fraud.hold_score_threshold',
    label: 'Hold Score Threshold',
    type: 'integer',
    description: 'Minimum fraud risk score to hold transfer for review (1-100)',
    min: 1,
    max: 100,
  },
  'ops.maintenance_mode': {
    key: 'ops.maintenance_mode',
    label: 'Maintenance Mode',
    type: 'boolean',
    description: 'Platform maintenance toggle; suspends money-moving operations',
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
      return `₹${(num / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
    }
  }
  if (def.type === 'boolean') {
    return value === 'true' ? 'Enabled (Active)' : 'Disabled (Normal)';
  }
  return value;
}

export function formatAllowedRange(def?: ConfigKeyDefinition): string {
  if (!def) return 'N/A';
  if (def.type === 'boolean') return 'true | false';
  if (def.type === 'money_minor') {
    return `${def.min?.toLocaleString() ?? '1'} to ${def.max?.toLocaleString() ?? '1,000,000,000,000'} paise`;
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
