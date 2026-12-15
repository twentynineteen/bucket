/**
 * BatchPosterframeStaging - the pre-flight list shown after a paste.
 *
 * Every row shows what the batch will do before any poster frame is touched:
 * the fetched title and current frame, or why the row cannot take part. The
 * wizard only ever walks the rows that are ready, so the count here is the
 * count the user will be stepping through.
 */

import { Badge } from '@shared/ui/badge'
import { Button } from '@shared/ui/button'
import { AlertTriangle, ListChecks, Loader2, Pencil, RefreshCw } from 'lucide-react'
import {
  posterFrameDisplayUrl,
  shownPosterFrameUrl,
  type BatchItem,
  type BatchItemStatus
} from '../internal/batchPosterframe'

const STATUS_LABELS: Record<BatchItemStatus, string> = {
  invalid: 'Not a Sprout video',
  loading: 'Loading',
  'fetch-failed': 'Fetch failed',
  ready: 'Ready',
  updated: 'Updated',
  skipped: 'Skipped',
  failed: 'Failed'
}

function statusVariant(
  status: BatchItemStatus
): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'updated') return 'default'
  if (status === 'fetch-failed' || status === 'failed' || status === 'invalid')
    return 'destructive'
  if (status === 'ready') return 'outline'
  return 'secondary'
}

/** One row's status as a badge, shared by the staging list and the summary. */
export function BatchStatusBadge({ status }: { status: BatchItemStatus }) {
  return <Badge variant={statusVariant(status)}>{STATUS_LABELS[status]}</Badge>
}

/** The frame Sprout shows for the row, cache-busted like the wizard pane. */
function RowThumbnail({ item }: { item: BatchItem }) {
  const url = shownPosterFrameUrl(item)
  return (
    <div className="bg-muted/30 border-border aspect-video w-24 shrink-0 overflow-hidden rounded border">
      {url && (
        <img
          src={posterFrameDisplayUrl(url, item.posterFrameVersion)}
          alt=""
          className="h-full w-full object-cover"
        />
      )}
    </div>
  )
}

export interface BatchPosterframeStagingProps {
  items: BatchItem[]
  /** Why no row can be fetched (no API key), or null. */
  blockedReason: string | null
  onRetryFetch: (key: string) => void
  onRetryFailedFetches: () => void
  onStart: () => void
  onEditList: () => void
}

export function BatchPosterframeStaging({
  items,
  blockedReason,
  onRetryFetch,
  onRetryFailedFetches,
  onStart,
  onEditList
}: BatchPosterframeStagingProps) {
  const ready = items.filter(item => item.status === 'ready').length
  const loading = items.filter(item => item.status === 'loading').length
  const invalid = items.filter(item => item.status === 'invalid').length
  const fetchFailed = items.filter(item => item.status === 'fetch-failed').length

  const canStart = ready > 0 && loading === 0

  return (
    <div className="space-y-4">
      <div className="bg-card border-border rounded-xl border p-4 shadow-sm">
        <div className="mb-3 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-foreground text-sm font-semibold">
              Videos in this batch
            </h2>
            <p className="text-muted-foreground mt-0.5 text-xs">
              {ready} ready
              {loading > 0 && `, ${loading} loading`}
              {fetchFailed > 0 && `, ${fetchFailed} failed to fetch`}
              {invalid > 0 && `, ${invalid} not recognised`}
            </p>
          </div>
          <div className="flex gap-2">
            {fetchFailed > 1 && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={onRetryFailedFetches}
                disabled={blockedReason !== null}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry all failed
              </Button>
            )}
            <Button variant="outline" size="sm" className="gap-1.5" onClick={onEditList}>
              <Pencil className="h-3.5 w-3.5" />
              Edit list
            </Button>
          </div>
        </div>

        {blockedReason && (
          <p
            role="alert"
            className="text-destructive mb-3 flex items-start gap-1.5 text-xs"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{blockedReason}</span>
          </p>
        )}

        <ul className="divide-border divide-y">
          {items.map(item => (
            <li key={item.key} className="flex items-center gap-3 py-2">
              <RowThumbnail item={item} />
              <div className="min-w-0 flex-1">
                <p className="text-foreground truncate text-sm font-medium">
                  {item.title ?? item.raw}
                </p>
                <p className="text-muted-foreground truncate text-xs">
                  {item.videoId ?? 'Not a Sprout video ID or URL'}
                  {item.error && ` - ${item.error}`}
                </p>
              </div>
              {item.status === 'loading' ? (
                <Loader2 className="text-muted-foreground h-4 w-4 animate-spin" />
              ) : (
                <BatchStatusBadge status={item.status} />
              )}
              {item.status === 'fetch-failed' && (
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => onRetryFetch(item.key)}
                  disabled={blockedReason !== null}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry fetch
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>

      <Button onClick={onStart} disabled={!canStart} className="gap-1.5">
        <ListChecks className="h-4 w-4" />
        Start checking {ready > 0 ? `${ready} ${ready === 1 ? 'video' : 'videos'}` : ''}
      </Button>
      {!canStart && loading === 0 && ready === 0 && (
        <p className="text-muted-foreground text-xs">
          No videos could be loaded, so there is nothing to update.
        </p>
      )}
    </div>
  )
}
