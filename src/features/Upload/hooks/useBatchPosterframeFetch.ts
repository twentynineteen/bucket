/**
 * useBatchPosterframeFetch
 *
 * Fills the staging list: every row marked `loading` is fetched from Sprout
 * for its title and current poster frame. The store is the queue, so a row
 * set back to `loading` by a retry is picked up by the same loop, and a fetch
 * that completes after the user navigated away still lands in the store.
 *
 * Each request goes through the shared browse guard (#155 R6): Sprout's
 * budget is account-wide, and this is the first bulk caller of the details
 * fetch, so it must not eat the reserve kept for uploads and poster frame
 * writes. The guard serialises requests and refuses them during a cooloff;
 * a refused row stays `loading` and is tried again once the cooloff ends.
 */

import { useSproutVideoApiKey } from '@shared/hooks'
import { isRateLimited } from '@shared/lib'
import { logger } from '@shared/utils'
import { useCallback, useEffect, useState } from 'react'
import { fetchSproutVideoDetails } from '../api'
import { BATCH_FETCH_CONCURRENCY, describeFetchError } from '../internal/batchPosterframe'
import {
  BudgetError,
  checkBrowseAllowed,
  recordRateLimited,
  runBrowseRequest
} from '../internal/sproutRateBudget'
import { NO_API_KEY_REASON } from '../internal/sproutVideoHelpers'
import { useBatchPosterframeStore } from './useBatchPosterframeStore'

/** Wait before re-trying rows refused while the budget is nearly spent. */
const RESERVE_RETRY_MS = 15_000

/**
 * Module-wide rather than per instance: the page can unmount and remount
 * while a request is in flight, and a fresh set would fetch the same rows
 * again.
 */
const inFlight = new Set<string>()

export function useBatchPosterframeFetch() {
  const { apiKey } = useSproutVideoApiKey()
  const items = useBatchPosterframeStore(state => state.items)
  const markFetched = useBatchPosterframeStore(state => state.markFetched)
  const markFetchFailed = useBatchPosterframeStore(state => state.markFetchFailed)
  const retryFetch = useBatchPosterframeStore(state => state.retryFetch)
  const retryFailedFetches = useBatchPosterframeStore(state => state.retryFailedFetches)

  // Bumped when a refused row should be tried again, so the effect re-runs
  // without any row changing.
  const [wakeups, setWakeups] = useState(0)

  useEffect(() => {
    if (!apiKey) return

    let wakeTimer: ReturnType<typeof setTimeout> | null = null
    const wakeIn = (ms: number) => {
      if (wakeTimer === null) wakeTimer = setTimeout(() => setWakeups(n => n + 1), ms)
    }

    for (const item of items) {
      if (inFlight.size >= BATCH_FETCH_CONCURRENCY) break
      if (item.status !== 'loading' || !item.videoId) continue
      if (inFlight.has(item.key)) continue

      inFlight.add(item.key)
      const { key, videoId } = item

      runBrowseRequest(() => fetchSproutVideoDetails(videoId, apiKey))
        .then(details => {
          // Freed before the store write: the write re-runs this effect, and a
          // slot still held here would stall the next row until nothing else
          // changed.
          inFlight.delete(key)
          markFetched(key, {
            title: details.title,
            posterFrameUrl: details.assets?.poster_frames?.[0] ?? null
          })
        })
        .catch((error: unknown) => {
          inFlight.delete(key)

          if (error instanceof BudgetError) {
            if (error.reason === 'cooloff') {
              // Left as loading: the cooloff is time-limited, so the row only
              // needs another pass once it has ended.
              const verdict = checkBrowseAllowed()
              const retryAt =
                !verdict.allowed && verdict.reason === 'cooloff'
                  ? verdict.retryAtEpochMs
                  : Date.now()
              wakeIn(Math.max(retryAt - Date.now(), 1000))
              return
            }
            // The reserve clears only when another request reports fresh
            // headers, which may never happen here; the row says why and
            // offers a retry rather than spinning.
            markFetchFailed(key, error.message)
            wakeIn(RESERVE_RETRY_MS)
            return
          }

          // A 429 here opens the shared cooloff so folder browsing elsewhere
          // backs off too; the row itself just reports and offers a retry.
          if (isRateLimited(error)) recordRateLimited()
          logger.warn(`Could not fetch Sprout video ${videoId}:`, error)
          markFetchFailed(key, describeFetchError(error))
        })
    }

    return () => {
      if (wakeTimer !== null) clearTimeout(wakeTimer)
    }
  }, [apiKey, items, markFetched, markFetchFailed, wakeups])

  const retry = useCallback((key: string) => retryFetch(key), [retryFetch])

  return {
    /** Why nothing can be fetched, or null when fetching is possible. */
    blockedReason: apiKey ? null : NO_API_KEY_REASON,
    retryFetch: retry,
    retryFailedFetches
  }
}
