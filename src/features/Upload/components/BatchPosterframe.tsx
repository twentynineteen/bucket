/**
 * BatchPosterframe page - replace the poster frames on a list of Sprout
 * videos, one at a time.
 *
 * Four screens over one store: paste the list, stage it (titles and current
 * frames fetched), walk it in the wizard, read the summary. The staging fetch
 * is mounted here rather than in the staging screen so rows keep loading
 * whichever screen is showing.
 */

import { useBreadcrumb } from '@shared/hooks'
import { Button } from '@shared/ui/button'
import { Label } from '@shared/ui/label'
import ErrorBoundary from '@shared/ui/layout/ErrorBoundary'
import { PageHeader } from '@shared/ui/layout/PageHeader'
import { AlertTriangle, ListPlus, RefreshCw } from 'lucide-react'
import React, { useMemo } from 'react'
import { useBatchPosterframeFetch } from '../hooks/useBatchPosterframeFetch'
import {
  selectCurrentItem,
  useBatchPosterframeStore
} from '../hooks/useBatchPosterframeStore'
import { parseBatchInput, summariseBatch } from '../internal/batchPosterframe'
import { BatchPosterframeStaging } from './BatchPosterframeStaging'
import { BatchPosterframeSummary } from './BatchPosterframeSummary'
import { BatchPosterframeWizard } from './BatchPosterframeWizard'

const BatchInput: React.FC = () => {
  const input = useBatchPosterframeStore(state => state.input)
  const setInput = useBatchPosterframeStore(state => state.setInput)
  const stage = useBatchPosterframeStore(state => state.stage)

  // Parsed live so the count under the box says what Load will do.
  const parsed = useMemo(() => parseBatchInput(input), [input])
  const valid = parsed.filter(item => item.videoId !== null).length
  const invalid = parsed.length - valid

  return (
    <div className="bg-card border-border max-w-2xl rounded-xl border p-4 shadow-sm">
      <div className="mb-3">
        <h2 className="text-foreground text-sm font-semibold">Sprout videos</h2>
        <p className="text-muted-foreground mt-0.5 text-xs">
          Paste Sprout video IDs or URLs, one per line or separated by commas.
        </p>
      </div>
      <div className="space-y-3">
        <Label htmlFor="batch-poster-frame-input" className="sr-only">
          Sprout video IDs or URLs
        </Label>
        <textarea
          id="batch-poster-frame-input"
          value={input}
          onChange={event => setInput(event.target.value)}
          rows={8}
          spellCheck={false}
          placeholder={'a1b2c3d4e5\nhttps://sproutvideo.com/videos/f6g7h8i9j0'}
          className="border-input placeholder:text-muted-foreground focus-visible:ring-ring w-full rounded-md border bg-transparent px-3 py-2 font-mono text-sm shadow-xs focus-visible:ring-1 focus-visible:outline-hidden"
        />
        <p className="text-muted-foreground text-xs">
          {valid} {valid === 1 ? 'video' : 'videos'} found
          {invalid > 0 &&
            `, ${invalid} ${invalid === 1 ? 'entry' : 'entries'} not recognised`}
        </p>
        <Button onClick={stage} disabled={parsed.length === 0} className="gap-1.5">
          <ListPlus className="h-4 w-4" />
          Load videos
        </Button>
      </div>
    </div>
  )
}

const BatchPosterframeContent: React.FC = () => {
  useBreadcrumb([
    { label: 'Upload content', href: '/upload/posterframe-batch' },
    { label: 'Batch posterframes' }
  ])

  const phase = useBatchPosterframeStore(state => state.phase)
  const items = useBatchPosterframeStore(state => state.items)
  const wizardKeys = useBatchPosterframeStore(state => state.wizardKeys)
  const currentIndex = useBatchPosterframeStore(state => state.currentIndex)
  const current = useBatchPosterframeStore(selectCurrentItem)
  const editList = useBatchPosterframeStore(state => state.editList)
  const start = useBatchPosterframeStore(state => state.start)
  const next = useBatchPosterframeStore(state => state.next)
  const back = useBatchPosterframeStore(state => state.back)
  const skip = useBatchPosterframeStore(state => state.skip)
  const reopen = useBatchPosterframeStore(state => state.reopen)
  const reset = useBatchPosterframeStore(state => state.reset)

  const { blockedReason, retryFetch, retryFailedFetches } = useBatchPosterframeFetch()

  const wizardItems = useMemo(
    () =>
      wizardKeys.flatMap(key => {
        const item = items.find(candidate => candidate.key === key)
        return item ? [item] : []
      }),
    [items, wizardKeys]
  )
  const pending = summariseBatch(wizardItems).pending

  return (
    <div className="h-full w-full overflow-x-hidden overflow-y-auto">
      <div className="w-full max-w-full pb-4">
        <PageHeader
          title="Batch posterframes"
          description="Replace the poster frames on a list of Sprout videos, checking each one by eye"
        />

        <div className="max-w-full space-y-4 px-6 py-4">
          {phase === 'input' && <BatchInput />}

          {phase === 'staging' && (
            <BatchPosterframeStaging
              items={items}
              blockedReason={blockedReason}
              onRetryFetch={retryFetch}
              onRetryFailedFetches={retryFailedFetches}
              onStart={start}
              onEditList={editList}
            />
          )}

          {phase === 'wizard' && current && (
            <BatchPosterframeWizard
              item={current}
              index={currentIndex}
              total={wizardKeys.length}
              pending={pending}
              onNext={next}
              onBack={back}
              onSkip={skip}
              onAbandon={reset}
            />
          )}

          {phase === 'summary' && (
            <BatchPosterframeSummary
              items={wizardItems}
              onReopen={reopen}
              onNewBatch={reset}
            />
          )}
        </div>
      </div>
    </div>
  )
}

const BatchPosterframe: React.FC = () => (
  <ErrorBoundary
    fallback={(error, retry) => (
      <div className="flex min-h-[400px] flex-col items-center justify-center p-8 text-center">
        <div className="max-w-md">
          <AlertTriangle className="text-destructive mx-auto mb-4 h-12 w-12" />
          <h2 className="text-foreground mb-4 text-2xl font-semibold">
            Batch posterframes error
          </h2>
          <p className="text-muted-foreground mb-6">
            {error?.message ?? 'An error occurred while loading the batch editor.'}
          </p>
          <Button onClick={retry}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Retry
          </Button>
        </div>
      </div>
    )}
  >
    <BatchPosterframeContent />
  </ErrorBoundary>
)

export default BatchPosterframe
