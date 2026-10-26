/**
 * Password Rule Validator matching SecurePay Keycloak Realm Policy:
 * length(10) and upperCase(1) and lowerCase(1) and digits(1) and specialChars(1) and notUsername
 */

export interface PasswordRuleResult {
  id: string;
  label: string;
  satisfied: boolean;
}

export type PasswordStrength = 'weak' | 'fair' | 'good' | 'strong';

export interface PasswordEvaluation {
  rules: PasswordRuleResult[];
  allSatisfied: boolean;
  score: number; // 0 to 6
  strength: PasswordStrength;
  strengthPercent: number; // 0 to 100
}

export function evaluatePassword(password: string, email = ''): PasswordEvaluation {
  const pwd = password || '';
  
  // Extract email local part (before @)
  const emailLocalPart = email.split('@')[0]?.trim().toLowerCase() || '';

  const hasMinLength = pwd.length >= 10;
  const hasUppercase = /[A-Z]/.test(pwd);
  const hasLowercase = /[a-z]/.test(pwd);
  const hasDigit = /[0-9]/.test(pwd);
  const hasSpecialChar = /[^A-Za-z0-9]/.test(pwd);
  
  // Not same as or containing email name (if at least 3 chars)
  const notEmailName = emailLocalPart.length < 3
    ? true
    : !pwd.toLowerCase().includes(emailLocalPart);

  const rules: PasswordRuleResult[] = [
    { id: 'length', label: 'At least 10 characters', satisfied: hasMinLength },
    { id: 'uppercase', label: 'At least one uppercase letter (A-Z)', satisfied: hasUppercase },
    { id: 'lowercase', label: 'At least one lowercase letter (a-z)', satisfied: hasLowercase },
    { id: 'digit', label: 'At least one number (0-9)', satisfied: hasDigit },
    { id: 'special', label: 'At least one special character (!@#$%^&*)', satisfied: hasSpecialChar },
    { id: 'notEmail', label: 'Does not contain your email name', satisfied: notEmailName },
  ];

  const satisfiedCount = rules.filter(r => r.satisfied).length;
  const allSatisfied = rules.every(r => r.satisfied);

  let strength: PasswordStrength = 'weak';
  if (satisfiedCount >= 6) {
    strength = 'strong';
  } else if (satisfiedCount >= 4) {
    strength = 'good';
  } else if (satisfiedCount === 3) {
    strength = 'fair';
  }

  const strengthPercent = Math.round((satisfiedCount / rules.length) * 100);

  return {
    rules,
    allSatisfied,
    score: satisfiedCount,
    strength,
    strengthPercent,
  };
}
