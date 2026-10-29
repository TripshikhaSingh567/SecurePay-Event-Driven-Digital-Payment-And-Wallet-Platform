/**
 * Password Rule Validator for SecurePay account security policy:
 * At least 10 characters, an uppercase letter, a lowercase letter, a number, a special character,
 * and does not contain the email address local part.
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
    { id: 'uppercase', label: 'An uppercase letter', satisfied: hasUppercase },
    { id: 'lowercase', label: 'A lowercase letter', satisfied: hasLowercase },
    { id: 'digit', label: 'A number', satisfied: hasDigit },
    { id: 'special', label: 'A special character', satisfied: hasSpecialChar },
    { id: 'notEmail', label: 'Does not contain your email', satisfied: notEmailName },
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
