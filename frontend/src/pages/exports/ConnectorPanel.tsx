import {
  Activity,
  ClipboardCheck,
  FlaskConical,
  KeyRound,
  Link2,
  Lock,
  Plus,
  Power,
  RefreshCw,
  Webhook,
} from 'lucide-react'

import { formatClock, formatDateLabel } from '@/api'
import type { ApiToken, WebhookEndpoint } from '@/api'

import { secondaryButtonClass } from './exportStyles'
import {
  DIAGNOSTIC_STATUS_META,
  TOKEN_STATUS_META,
  WEBHOOK_STATUS_META,
} from './exportMeta'

function isExpired(expiresAtUtc: string | null): boolean {
  if (!expiresAtUtc) return false
  return Date.parse(expiresAtUtc) < Date.parse('2026-12-07T09:45:00Z')
}

interface ConnectorPanelProps {
  tokens: readonly ApiToken[]
  webhooks: readonly WebhookEndpoint[]
  loading: boolean
  canManage: boolean
  onGenerateToken: () => void
  onRevokeToken: (token: ApiToken) => void
  onTestToken: (token: ApiToken) => void
  onRegisterWebhook: () => void
  onRotateWebhook: (webhook: WebhookEndpoint) => void
  onDisableWebhook: (webhook: WebhookEndpoint) => void
  onTestWebhook: (webhook: WebhookEndpoint) => void
  onDryRun: () => void
  dryRunStatus: 'healthy' | 'degraded' | 'failed' | null
}

export function ConnectorPanel({
  tokens,
  webhooks,
  loading,
  canManage,
  onGenerateToken,
  onRevokeToken,
  onTestToken,
  onRegisterWebhook,
  onRotateWebhook,
  onDisableWebhook,
  onTestWebhook,
  onDryRun,
  dryRunStatus,
}: ConnectorPanelProps) {
  const activeTokens = tokens.filter((token) => token.status === 'active').length
  const activeWebhooks = webhooks.filter(
    (webhook) => webhook.status === 'active',
  ).length

  return (
    <section
      aria-label="ERP connector settings"
      className="rounded-xl border border-slate-200 bg-white shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 px-3 py-2">
        <div>
          <h2 className="text-[13px] font-semibold text-slate-800">
            Connector settings
          </h2>
          <p className="text-[9.5px] text-slate-400">
            Scoped API tokens and signed webhook endpoints for downstream LAN
            systems
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {dryRunStatus && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-medium ring-1 ring-inset ${
                DIAGNOSTIC_STATUS_META[dryRunStatus].chip
              }`}
            >
              <Activity className="h-2.5 w-2.5" />
              Last dry run {DIAGNOSTIC_STATUS_META[dryRunStatus].label.toLowerCase()}
            </span>
          )}
          <button
            type="button"
            onClick={onDryRun}
            disabled={!canManage}
            className={secondaryButtonClass}
            title={
              canManage
                ? 'Validate queued payloads without writing to the ERP'
                : 'Read-only access'
            }
          >
            <FlaskConical className="h-3 w-3" />
            ERP dry run
          </button>
        </div>
      </div>

      <div className="grid gap-2.5 p-2.5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col rounded-lg border border-slate-200">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-2.5 py-1.5">
            <div className="flex items-center gap-1.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-slate-500">
                <KeyRound className="h-3 w-3" />
              </span>
              <div>
                <h3 className="text-[11.5px] font-semibold text-slate-700">
                  API tokens
                </h3>
                <p className="text-[8.5px] text-slate-400">
                  {activeTokens} active · {tokens.length} total
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onGenerateToken}
              disabled={!canManage}
              className="inline-flex items-center gap-1 rounded-md bg-brand-700 px-2 py-1 text-[10px] font-semibold text-white transition hover:bg-brand-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
            >
              <Plus className="h-3 w-3" />
              Generate
            </button>
          </div>

          <ul className="divide-y divide-slate-100">
            {loading &&
              Array.from({ length: 2 }).map((_, index) => (
                <li key={`token-skeleton-${index}`} className="animate-pulse px-2.5 py-2">
                  <div className="h-2.5 w-2/3 rounded bg-slate-100" />
                  <div className="mt-1 h-2 w-1/2 rounded bg-slate-100" />
                </li>
              ))}

            {!loading &&
              tokens.map((token) => {
                const status = TOKEN_STATUS_META[token.status]
                const expired = isExpired(token.expiresAtUtc)
                return (
                  <li key={token.id} className="px-2.5 py-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
                          <span className="truncate">{token.label}</span>
                          <span
                            className={`shrink-0 rounded-full px-1.5 py-0.5 text-[8px] font-medium ring-1 ring-inset ${status.chip}`}
                          >
                            {status.label}
                          </span>
                          {expired && token.status === 'active' && (
                            <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[8px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                              Expired
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-[9.5px] text-slate-500">
                          {token.maskedSecret}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {token.scopes.map((scope) => (
                            <span
                              key={scope}
                              className="rounded bg-slate-50 px-1 py-0.5 font-mono text-[8px] text-slate-500 ring-1 ring-inset ring-slate-200"
                            >
                              {scope}
                            </span>
                          ))}
                        </div>
                        <p className="mt-1 text-[8.5px] text-slate-400">
                          {token.lastUsedAtUtc
                            ? `Last used ${formatClock(token.lastUsedAtUtc)} IST · ${formatDateLabel(token.lastUsedAtUtc)}`
                            : 'Never used'}
                          {token.expiresAtUtc
                            ? ` · expires ${formatDateLabel(token.expiresAtUtc)}`
                            : ' · no expiry'}
                        </p>
                      </div>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onTestToken(token)}
                        disabled={!canManage}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[9px] font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <ClipboardCheck className="h-2.5 w-2.5" />
                        Test connection
                      </button>
                      <button
                        type="button"
                        onClick={() => onRevokeToken(token)}
                        disabled={!canManage || token.status === 'revoked'}
                        className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-1.5 py-0.5 text-[9px] font-medium text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Power className="h-2.5 w-2.5" />
                        Revoke
                      </button>
                    </div>
                  </li>
                )
              })}
          </ul>
        </div>

        <div className="flex min-w-0 flex-col rounded-lg border border-slate-200">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-2.5 py-1.5">
            <div className="flex items-center gap-1.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-slate-500">
                <Webhook className="h-3 w-3" />
              </span>
              <div>
                <h3 className="text-[11.5px] font-semibold text-slate-700">
                  Webhook endpoints
                </h3>
                <p className="text-[8.5px] text-slate-400">
                  {activeWebhooks} active · {webhooks.length} total
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRegisterWebhook}
              disabled={!canManage}
              className="inline-flex items-center gap-1 rounded-md bg-brand-700 px-2 py-1 text-[10px] font-semibold text-white transition hover:bg-brand-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
            >
              <Plus className="h-3 w-3" />
              Register
            </button>
          </div>

          <ul className="divide-y divide-slate-100">
            {loading &&
              Array.from({ length: 2 }).map((_, index) => (
                <li
                  key={`webhook-skeleton-${index}`}
                  className="animate-pulse px-2.5 py-2"
                >
                  <div className="h-2.5 w-2/3 rounded bg-slate-100" />
                  <div className="mt-1 h-2 w-1/2 rounded bg-slate-100" />
                </li>
              ))}

            {!loading &&
              webhooks.map((webhook) => {
                const status = WEBHOOK_STATUS_META[webhook.status]
                return (
                  <li key={webhook.id} className="px-2.5 py-1.5">
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
                      <span className="truncate">{webhook.label}</span>
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[8px] font-medium ring-1 ring-inset ${status.chip}`}
                      >
                        {status.label}
                      </span>
                      {webhook.failureCount > 0 && (
                        <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[8px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                          {webhook.failureCount} failed
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 truncate font-mono text-[9px] text-slate-500">
                      <Link2 className="h-2.5 w-2.5 shrink-0 text-slate-300" />
                      <span className="truncate">{webhook.url}</span>
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {webhook.events.map((event) => (
                        <span
                          key={event}
                          className="rounded bg-slate-50 px-1 py-0.5 font-mono text-[8px] text-slate-500 ring-1 ring-inset ring-slate-200"
                        >
                          {event}
                        </span>
                      ))}
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-[8.5px] text-slate-400">
                      <Lock className="h-2 w-2" />
                      {webhook.maskedSecret}
                      <span className="text-slate-300">·</span>
                      {webhook.lastDeliveryAtUtc
                        ? `last ${formatClock(webhook.lastDeliveryAtUtc)} IST`
                        : 'no deliveries'}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onTestWebhook(webhook)}
                        disabled={!canManage}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[9px] font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <ClipboardCheck className="h-2.5 w-2.5" />
                        Test
                      </button>
                      <button
                        type="button"
                        onClick={() => onRotateWebhook(webhook)}
                        disabled={!canManage || webhook.status === 'disabled'}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[9px] font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <RefreshCw className="h-2.5 w-2.5" />
                        Rotate secret
                      </button>
                      <button
                        type="button"
                        onClick={() => onDisableWebhook(webhook)}
                        disabled={!canManage || webhook.status === 'disabled'}
                        className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-1.5 py-0.5 text-[9px] font-medium text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Power className="h-2.5 w-2.5" />
                        Disable
                      </button>
                    </div>
                  </li>
                )
              })}
          </ul>
        </div>
      </div>

      <p className="flex items-center gap-1.5 border-t border-slate-100 px-3 py-1.5 text-[9px] text-slate-400">
        <Lock className="h-2.5 w-2.5" />
        Secrets are stored as hashes on the LAN node and never leave the plant
        network. All connector changes are written to the immutable audit trail.
      </p>
    </section>
  )
}
