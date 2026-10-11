import { CheckCircle2, Circle } from 'lucide-react'

export default function PasswordStrengthIndicator({
  password,
  evaluation,
}) {
  const { rules, satisfiedCount, strength, strengthLabel } = evaluation
  const showMeter = password.length > 0

  return (
    <div className="password-strength">
      <div className="password-strength-row">
        <span className="password-strength-label">Strength</span>
        {showMeter ? (
          <>
            <div
              className="password-strength-meter"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={rules.length}
              aria-valuenow={satisfiedCount}
              aria-label={`Password strength: ${strengthLabel}`}
            >
              {rules.map((rule, index) => (
                <span
                  key={rule.id}
                  className={`password-strength-segment${
                    index < satisfiedCount
                      ? ` password-strength-segment--filled password-strength-segment--${strength}`
                      : ''
                  }`}
                  aria-hidden="true"
                />
              ))}
            </div>
            <span
              className={`password-strength-value password-strength-value--${strength}`}
              aria-live="polite"
            >
              {strengthLabel}
            </span>
          </>
        ) : (
          <span className="password-strength-value password-strength-value--empty">
            <span className="sr-only">Password strength: </span>
            —
          </span>
        )}
      </div>

      <ul className="password-requirements" aria-label="Password requirements">
        {rules.map((rule) => (
          <li
            key={rule.id}
            className={`password-requirement${
              rule.satisfied ? ' password-requirement--met' : ''
            }`}
          >
            {rule.satisfied ? (
              <CheckCircle2 size={14} aria-hidden="true" />
            ) : (
              <Circle size={14} aria-hidden="true" />
            )}
            <span>{rule.label}</span>
            <span className="sr-only">
              {rule.satisfied ? 'Requirement met.' : 'Not met yet.'}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
