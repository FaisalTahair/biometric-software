import { Check, Copy, KeyRound, ShieldAlert, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { secondaryButtonClass } from './exportStyles'

interface SecretModalProps {
  title: string
  description: string
  secret: string
  auditRef: string
  onClose: () => void
}

export function SecretModal({
  title,
  description,
  secret,
  auditRef,
  onClose,
}: SecretModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const timer = window.setTimeout(() => closeRef.current?.focus(), 40)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.clearTimeout(timer)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  const copySecret = async () => {
    try {
      await navigator.clipboard.writeText(secret)
    } catch {
      // Clipboard can be blocked in kiosk mode; the field remains selectable.
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/45 p-4 pt-[10vh] backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="secret-modal-title"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-100">
              <KeyRound className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="secret-modal-title"
                className="text-[14px] font-semibold text-slate-900"
              >
                {title}
              </h2>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-500">
                {description}
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close secret dialog"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="px-4 py-3">
          <label
            htmlFor="secret-value"
            className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400"
          >
            Secret value
          </label>
          <div className="mt-1 flex items-center gap-1.5">
            <input
              id="secret-value"
              readOnly
              value={secret}
              onFocus={(event) => event.currentTarget.select()}
              className="h-9 min-w-0 flex-1 select-all rounded-lg border border-slate-300 bg-slate-50 px-2.5 font-mono text-[11px] text-slate-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
            <button
              type="button"
              onClick={copySecret}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>

          <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[10px] leading-relaxed text-amber-800">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              This secret is shown only once. Store it in the downstream system
              now — the console keeps a hash, not the plaintext.
            </span>
          </div>

          <div className="mt-2 flex items-center justify-between text-[9px] text-slate-400">
            <span>
              Audit reference{' '}
              <span className="font-mono text-slate-600">{auditRef}</span>
            </span>
            <span>LAN-only · no external assets</span>
          </div>

          <div className="mt-3 flex justify-end border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className={secondaryButtonClass}
            >
              I have stored the secret
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
