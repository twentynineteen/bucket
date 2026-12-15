/**
 * Batch poster frame internals.
 *
 * Pure helpers behind the batch poster frame editor: parsing a pasted list of
 * Sprout references into rows, deriving the text each frame carries, and the
 * cache-busting URL the "current on Sprout" pane needs after an update.
 * Nothing here touches React, Tauri or the network, so it is testable directly.
 */

import { titleToPosterFrameText } from '@shared/utils'
import { sproutVideoReferenceToId } from './parseSproutVideoUrl'

/**
 * Where a row is in the batch.
 *
 * - `invalid`: the pasted token is neither a Sprout id nor a Sprout URL. Kept
 *   as a row so the user sees what was dropped rather than losing it.
 * - `loading` / `fetch-failed` / `ready`: the staging fetch of title and
 *   current poster frame.
 * - `updated` / `skipped` / `failed`: the wizard's outcome for the row.
 */
export type BatchItemStatus =
  'invalid' | 'loading' | 'fetch-failed' | 'ready' | 'updated' | 'skipped' | 'failed'

/** Texts common enough to deserve a button under the text box. */
export const POSTER_FRAME_TEXT_PRESETS = ['Introduction', 'Module overview'] as const

/** Whether the frame text follows the video title or the user's own words. */
export type BatchTextMode = 'title' | 'custom'

export interface BatchItem {
  /** Stable identity: the Sprout id, or the raw token for an invalid row. */
  key: string
  /** What the user pasted, shown on invalid rows. */
  raw: string
  videoId: string | null
  /**
   * Every poster frame Sprout holds for the video, as found at fetch time and
   * replaced by the read-back after an update. Empty while unknown or when
   * Sprout has none yet.
   */
  posterFrameUrls: string[]
  /** The entry the "current on Sprout" pane shows; starts on the last, where an upload lands. */
  posterFrameIndex: number
  title: string | null
  /**
   * Bumped after every update. Sprout reuses the same asset URL for a changed
   * image, so this is the only way the refreshed frame becomes visible.
   */
  posterFrameVersion: number
  status: BatchItemStatus
  /** Why the last fetch or update failed, null otherwise. */
  error: string | null
  /** Resets to `title` for every row: a custom text is a per-video exception. */
  textMode: BatchTextMode
  customText: string
}

/** Concurrent detail fetches during staging. Sprout's budget is account-wide. */
export const BATCH_FETCH_CONCURRENCY = 3

/**
 * Parses a pasted list into rows. Separators are commas and newlines; each
 * token may be a bare Sprout id or a Sprout URL in either form. Duplicates
 * are dropped by id, so the same video pasted as a URL and as an id appears
 * once. Tokens that resolve to nothing become `invalid` rows.
 */
export function parseBatchInput(input: string): BatchItem[] {
  const seen = new Set<string>()
  const items: BatchItem[] = []

  for (const token of input.split(/[\n,]+/)) {
    const raw = token.trim()
    if (!raw) continue

    const videoId = sproutVideoReferenceToId(raw)
    const key = videoId ?? raw
    if (seen.has(key)) continue
    seen.add(key)

    items.push({
      key,
      raw,
      videoId,
      title: null,
      posterFrameUrls: [],
      posterFrameIndex: 0,
      posterFrameVersion: 0,
      status: videoId ? 'loading' : 'invalid',
      error: null,
      textMode: 'title',
      customText: ''
    })
  }

  return items
}

/** The text drawn on a row's frame under its current mode. */
export function posterFrameText(
  item: Pick<BatchItem, 'title' | 'textMode' | 'customText'>
): string {
  if (item.textMode === 'custom') return item.customText
  return titleToPosterFrameText(item.title ?? '')
}

/** The frame the "current on Sprout" pane shows, null when there is none. */
export function shownPosterFrameUrl(
  item: Pick<BatchItem, 'posterFrameUrls' | 'posterFrameIndex'>
): string | null {
  return item.posterFrameUrls[item.posterFrameIndex] || null
}

/** The entry a row opens on: the last frame, where an uploaded poster frame lands. */
export function lastPosterFrameIndex(posterFrameUrls: readonly string[]): number {
  return Math.max(posterFrameUrls.length - 1, 0)
}

/** Moves through the frames in either direction, wrapping at both ends. */
export function stepPosterFrameIndex(
  index: number,
  delta: number,
  count: number
): number {
  if (count <= 0) return 0
  return (((index + delta) % count) + count) % count
}

/**
 * The URL the "current on Sprout" pane loads. A version of zero is the frame
 * as first fetched and needs no bust; anything higher appends a query so the
 * browser reloads an asset whose URL did not change.
 */
export function posterFrameDisplayUrl(url: string, version: number): string {
  if (version === 0) return url
  return `${url}${url.includes('?') ? '&' : '?'}v=${version}`
}

export interface BatchSummary {
  updated: number
  skipped: number
  failed: number
  /** Rows the wizard has not reached a verdict on. */
  pending: number
}

export function summariseBatch(items: readonly BatchItem[]): BatchSummary {
  const summary: BatchSummary = { updated: 0, skipped: 0, failed: 0, pending: 0 }
  for (const item of items) {
    if (item.status === 'updated') summary.updated++
    else if (item.status === 'skipped') summary.skipped++
    else if (item.status === 'failed') summary.failed++
    else if (item.status === 'ready') summary.pending++
  }
  return summary
}

/** Describes a failed detail fetch for the staging row. */
export function describeFetchError(error: unknown): string {
  if (error instanceof Error) return error.message
  const text = String(error ?? '').trim()
  return text || 'Could not fetch this video from Sprout.'
}
