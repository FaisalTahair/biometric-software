import {
  AlertTriangle,
  CheckCircle2,
  FileDown,
  Info,
  PlugZap,
  Server,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import {
  DEFAULT_EXPORT_FILTERS,
  EXPORT_HISTORY_PAGE_SIZE,
  EXPORTS_AS_OF_UTC,
  SYNC_QUEUE_PAGE_SIZE,
  approveSyncJob,
  buildExportPreview,
  createWebhook,
  disableWebhook,
  downloadExportArtifact,
  fetchExportDataset,
  formatClock,
  formatDateLabel,
  generateApiToken,
  generateExportArtifact,
  getSyncQueueSummary,
  paginate,
  retrySyncJob,
  revokeApiToken,
  rotateWebhookSecret,
  runConnectionTest,
  runErpDryRun,
  toApiError,
} from '@/api'
import type {
  ApiToken,
  DiagnosticResult,
  ExportArtifact,
  ExportFilters,
  SyncJob,
  SyncJobState,
  WebhookEndpoint,
} from '@/api'
import { useAuth } from '@/store'

import { ConnectorPanel } from './ConnectorPanel'
import { DiagnosticModal } from './DiagnosticModal'
import { ExportBuilder } from './ExportBuilder'
import { ExportHistoryTable } from './ExportHistoryTable'
import { ReasonModal } from './ReasonModal'
import { SecretModal } from './SecretModal'
import { SyncQueuePanel } from './SyncQueuePanel'
import { TokenModal } from './TokenModal'
import type { TokenFormResult } from './TokenModal'
import { WebhookModal } from './WebhookModal'
import type { WebhookFormResult } from './WebhookModal'
import { tabClass } from './exportStyles'

type TabId = 'builder' | 'erp'

interface ToastState {
  tone: 'success' | 'info' | 'warning'
  message: string
}

type QueueAction = { kind: 'retry' | 'approve'; job: SyncJob }
type ConnectorAction =
  | { kind: 'revoke-token'; token: ApiToken }
  | { kind: 'disable-webhook'; webhook: WebhookEndpoint }

interface SecretState {
  title: string
  description: string
  secret: string
  auditRef: string
}

const MIN_REASON = 10

export function ExportsPage() {
  const { user, can } = useAuth()
  const canManage = can('exports:create')

  const [tab, setTab] = useState<TabId>('builder')

  const [history, setHistory] = useState<ExportArtifact[]>([])
  const [historyTotal, setHistoryTotal] = useState(0)
  const [jobs, setJobs] = useState<SyncJob[]>([])
  const [tokens, setTokens] = useState<ApiToken[]>([])
  const [webhooks, setWebhooks] = useState<WebhookEndpoint[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [filters, setFilters] = useState<ExportFilters>({
    ...DEFAULT_EXPORT_FILTERS,
  })
  const [reason, setReason] = useState('')
  const [generating, setGenerating] = useState(false)
  const [historyPage, setHistoryPage] = useState(1)

  const [stateFilter, setStateFilter] = useState<SyncJobState | 'all'>('all')
  const [queuePage, setQueuePage] = useState(1)

  const [queueAction, setQueueAction] = useState<QueueAction | null>(null)
  const [connectorAction, setConnectorAction] =
    useState<ConnectorAction | null>(null)
  const [tokenModalOpen, setTokenModalOpen] = useState(false)
  const [webhookModalOpen, setWebhookModalOpen] = useState(false)
  const [secret, setSecret] = useState<SecretState | null>(null)
  const [diagnostic, setDiagnostic] = useState<DiagnosticResult | null>(null)
  const [dryRunStatus, setDryRunStatus] = useState<
    'healthy' | 'degraded' | 'failed' | null
  >(null)
  const [toast, setToast] = useState<ToastState | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(null)

    fetchExportDataset()
      .then((dataset) => {
        if (cancelled) return
        setHistory(dataset.history)
        setHistoryTotal(dataset.history.length)
        setJobs(dataset.jobs)
        setTokens(dataset.tokens)
        setWebhooks(dataset.webhooks)
        setLoading(false)
      })
      .catch(() => {
        if (cancelled) return
        setLoadError(
          'The exports dataset could not be loaded from the LAN API.',
        )
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadKey])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 6500)
    return () => window.clearTimeout(timer)
  }, [toast])

  const actor = user
    ? `${user.displayName} (${user.operatorId})`
    : 'Unknown operator'

  const preview = useMemo(
    () => buildExportPreview(filters, jobs),
    [filters, jobs],
  )
  const queueSummary = useMemo(() => getSyncQueueSummary(jobs), [jobs])

  const historyWindow = useMemo(
    () => paginate(history, historyPage, EXPORT_HISTORY_PAGE_SIZE),
    [history, historyPage],
  )

  const filteredJobs = useMemo(
    () =>
      stateFilter === 'all'
        ? jobs
        : jobs.filter((job) => job.state === stateFilter),
    [jobs, stateFilter],
  )
  const queueWindow = useMemo(
    () => paginate(filteredJobs, queuePage, SYNC_QUEUE_PAGE_SIZE),
    [filteredJobs, queuePage],
  )

  useEffect(() => {
    if (historyPage !== historyWindow.page) setHistoryPage(historyWindow.page)
  }, [historyPage, historyWindow.page])

  useEffect(() => {
    if (queuePage !== queueWindow.page) setQueuePage(queueWindow.page)
  }, [queuePage, queueWindow.page])

  const updateFilters = (patch: Partial<ExportFilters>) => {
    setFilters((current) => {
      const next = { ...current, ...patch }
      if (next.fromDate > next.toDate) {
        if (patch.fromDate) next.toDate = next.fromDate
        else if (patch.toDate) next.fromDate = next.toDate
      }
      return next
    })
  }

  const resetFilters = () => {
    setFilters({ ...DEFAULT_EXPORT_FILTERS })
    setReason('')
  }

  const showToast = (tone: ToastState['tone'], message: string) => {
    setToast({ tone, message })
  }

  const handleGenerate = () => {
    if (!canManage || generating) return
    if (reason.trim().length < MIN_REASON) {
      showToast('warning', 'Add an audit reason of at least 10 characters.')
      return
    }
    if (preview.blockers.length > 0 || preview.recordCount === 0) {
      showToast('warning', preview.blockers[0] ?? 'No records in scope.')
      return
    }

    setGenerating(true)
    window.setTimeout(() => {
      void (async () => {
        try {
          const result = await generateExportArtifact(filters, jobs, {
            reason,
            actor,
            atUtc: EXPORTS_AS_OF_UTC,
          })
          setHistory((current) => [result.artifact, ...current])
          setHistoryTotal((total) => total + 1)
          setHistoryPage(1)
          setReason('')
          showToast('success', result.message)
        } catch (error) {
          showToast('warning', toApiError(error).message)
        } finally {
          setGenerating(false)
        }
      })()
    }, 550)
  }

  const handleDownload = async (artifact: ExportArtifact) => {
    if (artifact.status !== 'ready') {
      showToast(
        'warning',
        'This artifact failed to render — regenerate it before downloading.',
      )
      return
    }
    try {
      await downloadExportArtifact(artifact)
      showToast(
        'success',
        `Signed download started for ${artifact.fileName} (${artifact.recordCount.toLocaleString('en-IN')} records).`,
      )
    } catch (error) {
      showToast('warning', toApiError(error).message)
    }
  }

  const replaceJob = (next: SyncJob) => {
    setJobs((current) =>
      current.map((job) => (job.id === next.id ? next : job)),
    )
  }

  const handleQueueConfirm = (value: string) => {
    if (!queueAction) return
    const action = queueAction
    const input = { reason: value, actor, atUtc: EXPORTS_AS_OF_UTC }
    setQueueAction(null)
    void (async () => {
      try {
        const result =
          action.kind === 'retry'
            ? await retrySyncJob(action.job, input)
            : await approveSyncJob(action.job, input)

        replaceJob(result.job)
        setQueuePage(1)
        showToast(
          action.kind === 'retry' && action.job.state === 'dead_letter'
            ? 'warning'
            : 'success',
          result.message,
        )
      } catch (error) {
        showToast('warning', toApiError(error).message)
      }
    })()
  }

  const handleTokenGenerate = (result: TokenFormResult) => {
    void (async () => {
      try {
        const generated = await generateApiToken({
          label: result.label,
          scopes: result.scopes,
          expiresAtUtc: result.expiresAtUtc,
          actor,
          atUtc: EXPORTS_AS_OF_UTC,
        })
        setTokens((current) => [generated.record, ...current])
        setTokenModalOpen(false)
        setSecret({
          title: 'API token generated',
          description: 'Copy the token now. It is shown only once.',
          secret: generated.secret,
          auditRef: generated.auditRef,
        })
        showToast('success', generated.message)
      } catch (error) {
        showToast('warning', toApiError(error).message)
      }
    })()
  }

  const handleWebhookCreate = (result: WebhookFormResult) => {
    void (async () => {
      try {
        const created = await createWebhook({
          label: result.label,
          url: result.url,
          events: result.events,
          actor,
          atUtc: EXPORTS_AS_OF_UTC,
        })
        setWebhooks((current) => [created.record, ...current])
        setWebhookModalOpen(false)
        setSecret({
          title: 'Webhook registered',
          description:
            'Copy the signing secret into the receiving system. It is shown only once.',
          secret: created.secret,
          auditRef: created.auditRef,
        })
        showToast('success', created.message)
      } catch (error) {
        showToast('warning', toApiError(error).message)
      }
    })()
  }

  const handleRotateWebhook = (webhook: WebhookEndpoint) => {
    void (async () => {
      try {
        const rotated = await rotateWebhookSecret(webhook, {
          reason: 'Routine signing-key rotation',
          actor,
          atUtc: EXPORTS_AS_OF_UTC,
        })
        setWebhooks((current) =>
          current.map((item) =>
            item.id === rotated.record.id ? rotated.record : item,
          ),
        )
        setSecret({
          title: 'Signing secret rotated',
          description:
            'The previous secret is invalid immediately. Update the receiver before the next delivery.',
          secret: rotated.secret,
          auditRef: rotated.auditRef,
        })
        showToast('success', rotated.message)
      } catch (error) {
        showToast('warning', toApiError(error).message)
      }
    })()
  }

  const handleConnectorConfirm = (value: string) => {
    if (!connectorAction) return
    const action = connectorAction
    const input = { reason: value, actor, atUtc: EXPORTS_AS_OF_UTC }
    setConnectorAction(null)

    void (async () => {
      try {
        if (action.kind === 'revoke-token') {
          const result = await revokeApiToken(action.token, input)
          setTokens((current) =>
            current.map((token) =>
              token.id === result.record.id ? result.record : token,
            ),
          )
          showToast('success', result.message)
        } else {
          const result = await disableWebhook(action.webhook, input)
          setWebhooks((current) =>
            current.map((webhook) =>
              webhook.id === result.record.id ? result.record : webhook,
            ),
          )
          showToast('success', result.message)
        }
      } catch (error) {
        showToast('warning', toApiError(error).message)
      }
    })()
  }

  const ToastIcon =
    toast?.tone === 'success'
      ? CheckCircle2
      : toast?.tone === 'warning'
        ? ShieldAlert
        : Info

  const attention = queueSummary.failed + queueSummary.deadLetter

  return (
    <div className="space-y-2.5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Exports &amp; API
            </h1>
            <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-brand-700 ring-1 ring-inset ring-brand-100">
              Module 5
            </span>
          </div>
          <p className="mt-0.5 text-[12px] text-slate-500">
            Prescribed extracts, ERP / HRMS synchronisation and scoped LAN API
            access · GEM/2026/B/7906140
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-slate-600">
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1">
            <Server className="h-3 w-3 text-slate-400" />
            <span className="font-medium tabular-nums">
              {loading ? '—' : historyTotal}
            </span>{' '}
            artifacts
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 ${
              attention > 0
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
          >
            {attention > 0 ? (
              <AlertTriangle className="h-3 w-3" />
            ) : (
              <ShieldCheck className="h-3 w-3" />
            )}
            {loading ? '—' : attention} queue alerts
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[9.5px] text-slate-500">
            <PlugZap className="h-3 w-3 text-slate-400" />
            As of {formatClock(EXPORTS_AS_OF_UTC)} IST ·{' '}
            {formatDateLabel(EXPORTS_AS_OF_UTC)}
          </span>
        </div>
      </header>

      <nav
        aria-label="Exports module sections"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1.5"
      >
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            aria-current={tab === 'builder' ? 'page' : undefined}
            onClick={() => setTab('builder')}
            className={tabClass(tab === 'builder')}
          >
            <FileDown className="h-3.5 w-3.5" />
            Export builder
          </button>
          <button
            type="button"
            aria-current={tab === 'erp' ? 'page' : undefined}
            onClick={() => setTab('erp')}
            className={tabClass(tab === 'erp')}
          >
            <PlugZap className="h-3.5 w-3.5" />
            ERP integration
            {!loading && attention > 0 && (
              <span
                className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[8.5px] font-semibold tabular-nums ${
                  tab === 'erp'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {attention}
              </span>
            )}
          </button>
        </div>

        <p className="text-[9.5px] text-slate-400">
          {canManage
            ? 'Export and connector actions require an audit reason'
            : 'Read-only role — actions are disabled'}
        </p>
      </nav>

      {loadError ? (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-700">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Exports API unavailable</p>
            <p className="mt-0.5 text-red-600">{loadError}</p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="mt-1.5 font-medium text-red-800 underline underline-offset-2"
            >
              Retry request
            </button>
          </div>
        </div>
      ) : tab === 'builder' ? (
        <div className="space-y-2.5">
          <ExportBuilder
            filters={filters}
            preview={preview}
            canManage={canManage}
            generating={generating}
            reason={reason}
            onFilterChange={updateFilters}
            onReasonChange={setReason}
            onReset={resetFilters}
            onGenerate={handleGenerate}
          />

          <ExportHistoryTable
            rows={historyWindow.rows}
            loading={loading}
            page={historyWindow.page}
            pageCount={historyWindow.pageCount}
            from={historyWindow.from}
            to={historyWindow.to}
            total={historyWindow.total}
            onPageChange={setHistoryPage}
            onDownload={handleDownload}
          />
        </div>
      ) : (
        <div className="space-y-2.5">
          {!canManage && (
            <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[10.5px] text-slate-500">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>
                You can inspect the sync queue, connector settings and run
                diagnostics. Retrying batches, approving releases and rotating
                secrets require Super Admin or HR / Attendance Manager access.
              </span>
            </div>
          )}

          <SyncQueuePanel
            jobs={queueWindow.rows}
            summary={queueSummary}
            loading={loading}
            stateFilter={stateFilter}
            page={queueWindow.page}
            pageCount={queueWindow.pageCount}
            from={queueWindow.from}
            to={queueWindow.to}
            total={queueWindow.total}
            canManage={canManage}
            onStateFilter={(state) => {
              setStateFilter(state)
              setQueuePage(1)
            }}
            onPageChange={setQueuePage}
            onRetry={(job) => setQueueAction({ kind: 'retry', job })}
            onApprove={(job) => setQueueAction({ kind: 'approve', job })}
          />

          <ConnectorPanel
            tokens={tokens}
            webhooks={webhooks}
            loading={loading}
            canManage={canManage}
            dryRunStatus={dryRunStatus}
            onGenerateToken={() => setTokenModalOpen(true)}
            onRevokeToken={(token) =>
              setConnectorAction({ kind: 'revoke-token', token })
            }
            onTestToken={(token) => {
              void (async () => {
                try {
                  setDiagnostic(
                    await runConnectionTest('token', token, EXPORTS_AS_OF_UTC),
                  )
                } catch (error) {
                  showToast('warning', toApiError(error).message)
                }
              })()
            }}
            onRegisterWebhook={() => setWebhookModalOpen(true)}
            onRotateWebhook={handleRotateWebhook}
            onDisableWebhook={(webhook) =>
              setConnectorAction({ kind: 'disable-webhook', webhook })
            }
            onTestWebhook={(webhook) => {
              void (async () => {
                try {
                  setDiagnostic(
                    await runConnectionTest(
                      'webhook',
                      webhook,
                      EXPORTS_AS_OF_UTC,
                    ),
                  )
                } catch (error) {
                  showToast('warning', toApiError(error).message)
                }
              })()
            }}
            onDryRun={() => {
              void (async () => {
                try {
                  const result = await runErpDryRun(jobs, EXPORTS_AS_OF_UTC)
                  setDryRunStatus(result.status)
                  setDiagnostic(result)
                } catch (error) {
                  showToast('warning', toApiError(error).message)
                }
              })()
            }}
          />
        </div>
      )}

      {queueAction && (
        <ReasonModal
          key={`${queueAction.kind}-${queueAction.job.id}`}
          title={
            queueAction.kind === 'retry'
              ? queueAction.job.state === 'dead_letter'
                ? 'Release dead-letter batch'
                : 'Retry failed sync batch'
              : 'Approve guarded batch'
          }
          description={
            queueAction.kind === 'retry'
              ? 'The ERP connector re-sends the batch with the same idempotency key. Record why the replay is safe.'
              : 'Supervisor approval releases the batch and clears the payroll lock guard for this batch only.'
          }
          confirmLabel={
            queueAction.kind === 'retry'
              ? queueAction.job.state === 'dead_letter'
                ? 'Release batch'
                : 'Queue retry'
              : 'Approve & release'
          }
          danger={queueAction.job.state === 'dead_letter'}
          placeholder="e.g. ERP gateway timeout confirmed resolved; replay is safe with the preserved idempotency key."
          context={[
            { label: 'Batch', value: queueAction.job.batchRef },
            { label: 'Target', value: queueAction.job.target.toUpperCase() },
            {
              label: 'Attempts',
              value: `${queueAction.job.attemptCount}/${queueAction.job.maxAttempts}`,
            },
          ]}
          onClose={() => setQueueAction(null)}
          onConfirm={handleQueueConfirm}
        />
      )}

      {connectorAction && (
        <ReasonModal
          key={`${connectorAction.kind}-${
            connectorAction.kind === 'revoke-token'
              ? connectorAction.token.id
              : connectorAction.webhook.id
          }`}
          title={
            connectorAction.kind === 'revoke-token'
              ? 'Revoke API token'
              : 'Disable webhook endpoint'
          }
          description={
            connectorAction.kind === 'revoke-token'
              ? 'Revocation is immediate — the downstream system starts receiving 401 responses on its next call.'
              : 'Deliveries pause immediately. The endpoint keeps its configuration and can be re-enabled.'
          }
          confirmLabel={
            connectorAction.kind === 'revoke-token'
              ? 'Revoke token'
              : 'Disable endpoint'
          }
          danger
          placeholder="e.g. Credential rotated after the quarterly access review; replacement token already issued."
          context={
            connectorAction.kind === 'revoke-token'
              ? [
                  { label: 'Token', value: connectorAction.token.label },
                  { label: 'Token ID', value: connectorAction.token.id },
                  {
                    label: 'Scopes',
                    value: String(connectorAction.token.scopes.length),
                  },
                ]
              : [
                  { label: 'Endpoint', value: connectorAction.webhook.label },
                  { label: 'ID', value: connectorAction.webhook.id },
                  {
                    label: 'Failures',
                    value: String(connectorAction.webhook.failureCount),
                  },
                ]
          }
          onClose={() => setConnectorAction(null)}
          onConfirm={handleConnectorConfirm}
        />
      )}

      {tokenModalOpen && (
        <TokenModal
          onClose={() => setTokenModalOpen(false)}
          onConfirm={handleTokenGenerate}
        />
      )}

      {webhookModalOpen && (
        <WebhookModal
          onClose={() => setWebhookModalOpen(false)}
          onConfirm={handleWebhookCreate}
        />
      )}

      {secret && (
        <SecretModal
          title={secret.title}
          description={secret.description}
          secret={secret.secret}
          auditRef={secret.auditRef}
          onClose={() => setSecret(null)}
        />
      )}

      {diagnostic && (
        <DiagnosticModal
          result={diagnostic}
          onClose={() => setDiagnostic(null)}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 right-4 z-[80] flex max-w-sm items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[11.5px] shadow-lg shadow-slate-900/10 ${
            toast.tone === 'success'
              ? 'border-emerald-200 bg-white text-emerald-800'
              : toast.tone === 'warning'
                ? 'border-amber-200 bg-white text-amber-800'
                : 'border-slate-200 bg-white text-slate-700'
          }`}
        >
          <ToastIcon
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              toast.tone === 'success'
                ? 'text-emerald-500'
                : toast.tone === 'warning'
                  ? 'text-amber-500'
                  : 'text-slate-400'
            }`}
          />
          <p className="min-w-0 flex-1 leading-relaxed">{toast.message}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="mt-0.5 text-slate-400 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}
