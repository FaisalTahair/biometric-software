import { Check, Circle } from 'lucide-react'

export const PASSWORD_MIN_LENGTH = 12

export interface PasswordRule {
  id: string
  label: string
  test: (value: string) => boolean
}

export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    id: 'length',
    label: `At least ${PASSWORD_MIN_LENGTH} characters`,
    test: (value) => value.length >= PASSWORD_MIN_LENGTH,
  },
  {
    id: 'upper',
    label: 'One uppercase letter (A–Z)',
    test: (value) => /[A-Z]/.test(value),
  },
  {
    id: 'lower',
    label: 'One lowercase letter (a–z)',
    test: (value) => /[a-z]/.test(value),
  },
  {
    id: 'number',
    label: 'One number (0–9)',
    test: (value) => /\d/.test(value),
  },
  {
    id: 'symbol',
    label: 'One symbol (! @ # $ % …)',
    test: (value) => /[^A-Za-z0-9]/.test(value),
  },
]

export function passwordScore(value: string): number {
  return PASSWORD_RULES.reduce(
    (score, rule) => score + (rule.test(value) ? 1 : 0),
    0,
  )
}

export function passwordMeetsPolicy(value: string): boolean {
  return passwordScore(value) === PASSWORD_RULES.length
}

export function passwordStrength(value: string): {
  score: number
  label: string
  barClass: string
  textClass: string
} {
  const score = passwordScore(value)

  if (score <= 1) {
    return { score, label: 'Very weak', barClass: 'bg-red-500', textClass: 'text-red-600' }
  }
  if (score === 2) {
    return { score, label: 'Weak', barClass: 'bg-orange-500', textClass: 'text-orange-600' }
  }
  if (score === 3) {
    return { score, label: 'Fair', barClass: 'bg-amber-500', textClass: 'text-amber-600' }
  }
  if (score === 4) {
    return { score, label: 'Good', barClass: 'bg-brand-500', textClass: 'text-brand-700' }
  }
  return { score, label: 'Strong', barClass: 'bg-emerald-500', textClass: 'text-emerald-600' }
}

/** Live policy checklist with a five-segment strength meter. */
export function PasswordPolicy({
  password,
  className = '',
}: {
  password: string
  className?: string
}) {
  const strength = passwordStrength(password)

  return (
    <div className={className}>
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-500">Password strength</span>
        <span className={`font-medium ${password ? strength.textClass : 'text-slate-400'}`}>
          {password ? strength.label : '—'}
        </span>
      </div>

      <div className="mt-1.5 flex gap-1" aria-hidden="true">
        {PASSWORD_RULES.map((rule, index) => (
          <span
            key={rule.id}
            className={`h-1 flex-1 rounded-full ${
              index < strength.score ? strength.barClass : 'bg-slate-200'
            }`}
          />
        ))}
      </div>

      <ul className="mt-2.5 grid gap-1">
        {PASSWORD_RULES.map((rule) => {
          const passed = rule.test(password)
          return (
            <li
              key={rule.id}
              className={`flex items-center gap-1.5 text-[11px] ${
                passed ? 'text-emerald-600' : 'text-slate-500'
              }`}
            >
              {passed ? (
                <Check className="h-3 w-3 shrink-0" />
              ) : (
                <Circle className="h-2.5 w-2.5 shrink-0 text-slate-300" />
              )}
              <span>{rule.label}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
