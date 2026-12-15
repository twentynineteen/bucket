/**
 * BatchPosterframeSummary - the end-of-batch report.
 *
 * Lists every row the wizard walked with its outcome, and lets a failed row
 * be reopened in the wizard rather than re-pasted.
 */

import { Button } from '@shared/ui/button'
import { RefreshCw, RotateCcw } from 'lucide-react'
import { summariseBatch, type BatchItem } from '../internal/batchPosterframe'
import { BatchStatusBadge } from './BatchPosterframeStaging'

export interface BatchPosterframeSummaryProps {
  /** The rows the wizard walked, in order. */
  items: BatchItem[]
  onReopen: (key: string) => void
  onNewBatch: () => void
}

export function BatchPosterframeSummary({
  items,
  onReopen,
  onNewBatch
}: BatchPosterframeSummaryProps) {
  const summary = summariseBatch(items)

  return (
    <div className="space-y-4">
      <div className="bg-card border-border rounded-xl border p-4 shadow-sm">
        <div className="mb-3">
          <h2 className="text-foreground text-sm font-semibold">Batch complete</h2>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {summary.updated} updated, {summary.skipped} skipped, {summary.failed} failed
            {summary.pending > 0 && `, ${summary.pending} not reached`}
          </p>
        </div>

        <ul className="divide-border divide-y">
          {items.map(item => (
            <li key={item.key} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-foreground truncate text-sm font-medium">
                  {item.title ?? item.raw}
                </p>
                <p className="text-muted-foreground truncate text-xs">
                  {item.videoId}
                  {item.error && ` - ${item.error}`}
                </p>
              </div>
              <BatchStatusBadge status={item.status} />
              {item.status !== 'updated' && (
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => onReopen(item.key)}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {item.status === 'failed' ? 'Retry' : 'Open'}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>

      <Button onClick={onNewBatch} variant="outline" className="gap-1.5">
        <RotateCcw className="h-4 w-4" />
        Start a new batch
      </Button>
    </div>
  )
}
