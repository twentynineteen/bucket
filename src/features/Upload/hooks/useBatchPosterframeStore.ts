/**
 * useBatchPosterframeStore
 *
 * Session state for the batch poster frame editor. A Zustand store rather
 * than page state so a half-done batch survives navigating to another page:
 * losing forty rows to a mis-click is the kind of thing that gets a feature
 * abandoned. Holds only ids, titles, statuses, text and URLs, never image
 * bytes, and nothing persists across an app restart.
 */

import { create } from 'zustand'
import {
  parseBatchInput,
  posterFrameText,
  stepPosterFrameIndex,
  type BatchItem,
  type BatchTextMode
} from '../internal/batchPosterframe'
import type { SproutPosterFrames } from '../internal/sproutVideoHelpers'

/** Which screen the editor is on. */
type BatchPhase = 'input' | 'staging' | 'wizard' | 'summary'

export interface BatchPosterframeState {
  phase: BatchPhase
  /** The pasted text, kept so "Edit list" brings it back. */
  input: string
  items: BatchItem[]
  /** Keys the wizard walks, fixed when it starts: the rows that were ready. */
  wizardKeys: string[]
  currentIndex: number
  /**
   * Key of the row whose update is in flight, or null. Held here rather than
   * in the editor so a page that unmounts and remounts mid-request shows the
   * request as still running instead of offering a second one.
   */
  updatingKey: string | null

  setInput: (input: string) => void
  /** Parses the input into rows and opens the staging list. */
  stage: () => void
  /** Back to the textarea with the input intact. */
  editList: () => void
  markFetched: (key: string, details: { title: string } & SproutPosterFrames) => void
  /** Moves the "current on Sprout" pane through the frames, wrapping. */
  stepPosterFrame: (key: string, delta: number) => void
  markFetchFailed: (key: string, error: string) => void
  retryFetch: (key: string) => void
  /** Sets every fetch-failed row back to loading in one go. */
  retryFailedFetches: () => void
  /** Opens the wizard over the ready rows. No-op when there are none. */
  start: () => void
  goTo: (index: number) => void
  /** Advances, or ends on the summary after the last row. */
  next: () => void
  back: () => void
  /** Marks the current row skipped unless it was already updated, then advances. */
  skip: () => void
  setTextMode: (key: string, mode: BatchTextMode) => void
  setCustomText: (key: string, text: string) => void
  /**
   * Records an accepted update. Null frames (the read-back failed) keep the
   * ones on file, since Sprout reuses the URL, and still bump the version so
   * the pane reloads.
   */
  markUpdated: (key: string, frames: SproutPosterFrames | null) => void
  markFailed: (key: string, error: string) => void
  setUpdating: (key: string | null) => void
  /** Reopens the wizard on one row, from the summary's retry. */
  reopen: (key: string) => void
  reset: () => void
}

const INITIAL = {
  phase: 'input' as BatchPhase,
  input: '',
  items: [] as BatchItem[],
  wizardKeys: [] as string[],
  currentIndex: 0,
  updatingKey: null as string | null
}

/** Statuses a row can hold once the wizard has reached it. */
const WIZARD_STATUSES: ReadonlySet<BatchItem['status']> = new Set([
  'ready',
  'updated',
  'skipped',
  'failed'
])

function updateItem(
  items: BatchItem[],
  key: string,
  change: (item: BatchItem) => BatchItem
): BatchItem[] {
  return items.map(item => (item.key === key ? change(item) : item))
}

export const useBatchPosterframeStore = create<BatchPosterframeState>((set, get) => ({
  ...INITIAL,

  setInput: input => set({ input }),

  stage: () => set(state => ({ items: parseBatchInput(state.input), phase: 'staging' })),

  editList: () => set({ phase: 'input', items: [], wizardKeys: [], currentIndex: 0 }),

  markFetched: (key, { title, posterFrameUrls, selectedPosterFrameIndex }) =>
    set(state => ({
      items: updateItem(state.items, key, item =>
        // A retry that lands after the batch moved on must not resurrect a row.
        item.status === 'loading'
          ? {
              ...item,
              title,
              posterFrameUrls,
              selectedPosterFrameIndex,
              posterFrameIndex: selectedPosterFrameIndex ?? 0,
              // A timestamp, not a counter: a counter restarts per batch, so a
              // video updated in an earlier batch would show its cached frame.
              posterFrameVersion: Date.now(),
              status: 'ready',
              error: null
            }
          : item
      )
    })),

  markFetchFailed: (key, error) =>
    set(state => ({
      items: updateItem(state.items, key, item =>
        item.status === 'loading' ? { ...item, status: 'fetch-failed', error } : item
      )
    })),

  retryFetch: key =>
    set(state => ({
      items: updateItem(state.items, key, item =>
        item.status === 'fetch-failed'
          ? { ...item, status: 'loading', error: null }
          : item
      )
    })),

  retryFailedFetches: () =>
    set(state => ({
      items: state.items.map(item =>
        item.status === 'fetch-failed'
          ? { ...item, status: 'loading', error: null }
          : item
      )
    })),

  start: () => {
    const keys = get()
      .items.filter(item => item.status === 'ready')
      .map(item => item.key)
    if (keys.length === 0) return
    set({ wizardKeys: keys, currentIndex: 0, phase: 'wizard' })
  },

  goTo: index =>
    set(state => ({
      currentIndex: Math.min(Math.max(index, 0), Math.max(state.wizardKeys.length - 1, 0))
    })),

  next: () =>
    set(state =>
      state.currentIndex >= state.wizardKeys.length - 1
        ? { phase: 'summary' }
        : { currentIndex: state.currentIndex + 1 }
    ),

  back: () => set(state => ({ currentIndex: Math.max(state.currentIndex - 1, 0) })),

  skip: () => {
    const { wizardKeys, currentIndex, items } = get()
    const key = wizardKeys[currentIndex]
    if (key !== undefined) {
      set({
        items: updateItem(items, key, item =>
          item.status === 'updated' ? item : { ...item, status: 'skipped', error: null }
        )
      })
    }
    get().next()
  },

  setTextMode: (key, mode) =>
    set(state => ({
      items: updateItem(state.items, key, item => ({
        ...item,
        textMode: mode,
        // Custom starts from the derived title so the user edits rather than retypes.
        customText:
          mode === 'custom' && item.customText === ''
            ? posterFrameText({ ...item, textMode: 'title' })
            : item.customText
      }))
    })),

  setCustomText: (key, text) =>
    set(state => ({
      items: updateItem(state.items, key, item => ({ ...item, customText: text }))
    })),

  // Both verdict writes are guarded: a request that lands after the batch was
  // replaced must not turn a freshly pasted row with the same id into an
  // "updated" row that never loads.
  markUpdated: (key, frames) =>
    set(state => ({
      items: updateItem(state.items, key, item =>
        WIZARD_STATUSES.has(item.status)
          ? {
              ...item,
              status: 'updated',
              error: null,
              ...(frames ?? {}),
              // Back on the frame Sprout now shows: the one just uploaded.
              posterFrameIndex: frames?.selectedPosterFrameIndex ?? item.posterFrameIndex,
              posterFrameVersion: Date.now()
            }
          : item
      )
    })),

  stepPosterFrame: (key, delta) =>
    set(state => ({
      items: updateItem(state.items, key, item => ({
        ...item,
        posterFrameIndex: stepPosterFrameIndex(
          item.posterFrameIndex,
          delta,
          item.posterFrameUrls.length
        )
      }))
    })),

  markFailed: (key, error) =>
    set(state => ({
      items: updateItem(state.items, key, item =>
        WIZARD_STATUSES.has(item.status) ? { ...item, status: 'failed', error } : item
      )
    })),

  setUpdating: key => set({ updatingKey: key }),

  reopen: key =>
    set(state => {
      const index = state.wizardKeys.indexOf(key)
      return index === -1 ? state : { phase: 'wizard', currentIndex: index }
    }),

  reset: () => set({ ...INITIAL })
}))

/** The row the wizard is showing, or undefined outside the wizard. */
export function selectCurrentItem(state: BatchPosterframeState): BatchItem | undefined {
  const key = state.wizardKeys[state.currentIndex]
  return key === undefined ? undefined : state.items.find(item => item.key === key)
}
