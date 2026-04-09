/**
 * Authentication utility functions for password validation and CSRF protection.
 * 
 * Note: With HttpOnly cookie authentication, JWT token functions (decodeJWT,
 * isTokenExpired, getSecondsUntilExpiry) are no longer needed as tokens
 * cannot be accessed from JavaScript.
 */

/**
 * Get CSRF token from the wv_csrf_token cookie.
 * Returns null if not found or if running on server-side.
 */
export function getCsrfToken(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/wv_csrf_token=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Password strength validation matching backend requirements.
 * Returns { isValid, errors } where errors is an array of failed requirements.
 */
export function validatePasswordStrength(password: string): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  if (password.length < 8) {
    errors.push('Password must be at least 8 characters long');
  }
  if (!/[A-Z]/.test(password)) {
    errors.push('Password must contain at least one uppercase letter');
  }
  if (!/[a-z]/.test(password)) {
    errors.push('Password must contain at least one lowercase letter');
  }
  if (!/\d/.test(password)) {
    errors.push('Password must contain at least one digit');
  }
  if (!/[!@#$%^&*(),.?":{}|<>_\-+=\[\]\\;'`~]/.test(password)) {
    errors.push('Password must contain at least one special character');
  }
  
  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Calculate password strength score (0-5).
 */
export function getPasswordStrength(password: string): { score: number; label: string; color: string } {
  let score = 0;
  
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[a-z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[!@#$%^&*(),.?":{}|<>_\-+=\[\]\\;'`~]/.test(password)) score++;
  
  // Cap at 5 for display purposes
  score = Math.min(5, score);
  
  const labels: Record<number, { label: string; color: string }> = {
    0: { label: 'Very Weak', color: '#ef4444' },
    1: { label: 'Weak', color: '#f97316' },
    2: { label: 'Fair', color: '#eab308' },
    3: { label: 'Good', color: '#84cc16' },
    4: { label: 'Strong', color: '#22c55e' },
    5: { label: 'Very Strong', color: '#10b981' },
  };
  
  return { score, ...labels[score] };
}
