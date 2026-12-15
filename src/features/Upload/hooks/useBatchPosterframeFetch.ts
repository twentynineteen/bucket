/**
 * useBatchPosterframeFetch
 *
 * Fills the staging list: every row marked `loading` is fetched from Sprout
 * for its title and current poster frame, a few at a time. The store is the
 * queue, so a row set back to `loading` by a retry is picked up by the same
 * loop, and a fetch that completes after the user navigated away still lands
 * in the store.
 */

import { useSproutVideoApiKey } from '@shared/hooks'
import { isRateLimited } from '@shared/lib'
import { logger } from '@shared/utils'
import { useCallback, useEffect, useRef } from 'react'
import { fetchSproutVideoDetails } from '../api'
import { BATCH_FETCH_CONCURRENCY, describeFetchError } from '../internal/batchPosterframe'
import { recordRateLimited } from '../internal/sproutRateBudget'
import { NO_API_KEY_REASON } from '../internal/sproutVideoHelpers'
import { useBatchPosterframeStore } from './useBatchPosterframeStore'

export function useBatchPosterframeFetch() {
  const { apiKey } = useSproutVideoApiKey()
  const items = useBatchPosterframeStore(state => state.items)
  const markFetched = useBatchPosterframeStore(state => state.markFetched)
  const markFetchFailed = useBatchPosterframeStore(state => state.markFetchFailed)
  const retryFetch = useBatchPosterframeStore(state => state.retryFetch)

  const inFlight = useRef(new Set<string>())

  useEffect(() => {
    if (!apiKey) return

    for (const item of items) {
      if (inFlight.current.size >= BATCH_FETCH_CONCURRENCY) break
      if (item.status !== 'loading' || !item.videoId) continue
      if (inFlight.current.has(item.key)) continue

      inFlight.current.add(item.key)
      const { key, videoId } = item

      fetchSproutVideoDetails(videoId, apiKey)
        .then(details => {
          // Freed before the store write: the write re-runs this effect, and a
          // slot still held here would stall the next row until nothing else
          // changed.
          inFlight.current.delete(key)
          markFetched(key, {
            title: details.title,
            posterFrameUrl: details.assets?.poster_frames?.[0] ?? null
          })
        })
        .catch((error: unknown) => {
          inFlight.current.delete(key)
          // A 429 here opens the shared cooloff so folder browsing elsewhere
          // backs off too; the row itself just reports and offers a retry.
          if (isRateLimited(error)) recordRateLimited()
          logger.warn(`Could not fetch Sprout video ${videoId}:`, error)
          markFetchFailed(key, describeFetchError(error))
        })
    }
  }, [apiKey, items, markFetched, markFetchFailed])

  const retry = useCallback((key: string) => retryFetch(key), [retryFetch])

  return {
    /** Why nothing can be fetched, or null when fetching is possible. */
    blockedReason: apiKey ? null : NO_API_KEY_REASON,
    retryFetch: retry
  }
}
