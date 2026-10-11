export const PASSWORD_MIN_LENGTH = 8

export const passwordRules = [
  {
    id: 'length',
    label: `At least ${PASSWORD_MIN_LENGTH} characters`,
    requirement: `be at least ${PASSWORD_MIN_LENGTH} characters long`,
    test: (password) => password.length >= PASSWORD_MIN_LENGTH,
  },
  {
    id: 'uppercase',
    label: 'An uppercase letter (A–Z)',
    requirement: 'contain an uppercase letter (A–Z)',
    test: (password) => /[A-Z]/.test(password),
  },
  {
    id: 'lowercase',
    label: 'A lowercase letter (a–z)',
    requirement: 'contain a lowercase letter (a–z)',
    test: (password) => /[a-z]/.test(password),
  },
  {
    id: 'number',
    label: 'A number (0–9)',
    requirement: 'contain a number (0–9)',
    test: (password) => /[0-9]/.test(password),
  },
  {
    id: 'special',
    label: 'A special character (e.g. !, @, #, $, %, &)',
    requirement: 'contain a special character (e.g. !, @, #, $, %, &)',
    test: (password) => /[^A-Za-z0-9\s]/.test(password),
  },
]

export const passwordStrengthLabels = {
  weak: 'Weak',
  fair: 'Fair',
  good: 'Good',
  strong: 'Strong',
}

export function evaluatePassword(password) {
  const rules = passwordRules.map((rule) => ({
    id: rule.id,
    label: rule.label,
    requirement: rule.requirement,
    satisfied: rule.test(password),
  }))

  const satisfiedCount = rules.filter((rule) => rule.satisfied).length

  let strength = 'weak'
  if (satisfiedCount >= passwordRules.length) {
    strength = 'strong'
  } else if (satisfiedCount === 4) {
    strength = 'good'
  } else if (satisfiedCount === 3) {
    strength = 'fair'
  }

  return {
    rules,
    satisfiedCount,
    strength,
    strengthLabel: passwordStrengthLabels[strength],
  }
}

export function getPasswordErrors(password) {
  if (password.trim().length === 0) {
    return ['not be empty or contain only spaces']
  }
  return passwordRules
    .filter((rule) => !rule.test(password))
    .map((rule) => rule.requirement)
}
