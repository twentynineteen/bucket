/**
 * useBatchPosterframeEditor
 *
 * The wizard's editor for one row: the sticky template and background, the
 * live canvas, the per-row text mode, the remembered "confirm each update"
 * preference, and the update itself. Composes the same primitives as the
 * Posterframe page rather than `usePosterFrameForUpload`, whose shared
 * localStorage preferences include a Graphics-folder copy that needs a
 * project path this surface does not have.
 */

import { useSproutVideoApiKey } from '@shared/hooks'
import { logger } from '@shared/utils'
import { useState } from 'react'
import { toast } from 'sonner'
import { fetchSproutVideoDetails, setSproutPosterFrame } from '../api'
import { posterFrameText, type BatchItem } from '../internal/batchPosterframe'
import {
  exportCanvasJpegUnder,
  POSTER_FRAME_MAX_BYTES,
  posterFrameDelay,
  posterFrameFileStem,
  sendPosterFrameWithRetry
} from '../internal/posterFrame'
import { NO_API_KEY_REASON, sproutPosterFrames } from '../internal/sproutVideoHelpers'
import type { PosterFrameStatus } from '../types'
import { useBatchPosterframeStore } from './useBatchPosterframeStore'
import { usePosterframeSource } from './usePosterframeSource'

/** Remembered between sessions: a workflow preference, not a safety setting. */
const CONFIRM_EACH_KEY = 'posterframe-batch-confirm-each'

const NO_TEXT_REASON = 'Enter the text that goes on the poster frame.'

function readConfirmEach(): boolean {
  try {
    return localStorage.getItem(CONFIRM_EACH_KEY) !== 'false'
  } catch (error) {
    logger.warn('Failed to read the batch confirmation preference:', error)
    return true
  }
}

function writeConfirmEach(value: boolean): void {
  try {
    localStorage.setItem(CONFIRM_EACH_KEY, String(value))
  } catch (error) {
    logger.warn('Failed to save the batch confirmation preference:', error)
  }
}

export function useBatchPosterframeEditor(item: BatchItem) {
  const { apiKey } = useSproutVideoApiKey()
  const setTextMode = useBatchPosterframeStore(state => state.setTextMode)
  const setCustomText = useBatchPosterframeStore(state => state.setCustomText)
  const markUpdated = useBatchPosterframeStore(state => state.markUpdated)
  const markFailed = useBatchPosterframeStore(state => state.markFailed)
  const updatingKey = useBatchPosterframeStore(state => state.updatingKey)
  const setUpdating = useBatchPosterframeStore(state => state.setUpdating)

  const text = posterFrameText(item)

  // Template and background are sticky across the batch: the source hook
  // holds them, and only the text changes from row to row.
  const {
    template,
    setTemplate,
    backgrounds,
    selectedFilePath,
    selectedFileBlob,
    selectFile,
    canvasRef,
    draw,
    offAspect,
    unavailableReason
  } = usePosterframeSource(text)

  const [confirmEach, setConfirmEachState] = useState(readConfirmEach)
  const setConfirmEach = (value: boolean) => {
    setConfirmEachState(value)
    writeConfirmEach(value)
  }

  const [confirmOpen, setConfirmOpen] = useState(false)
  const [status, setStatus] = useState<PosterFrameStatus>('idle')
  const [error, setError] = useState<string | null>(null)

  // Per-row request state: moving to another row must not carry a success
  // banner or an error across. Adjusted during render, React's pattern for
  // state that follows a prop, so no frame shows the stale value.
  const [statusKey, setStatusKey] = useState(item.key)
  if (statusKey !== item.key) {
    setStatusKey(item.key)
    setStatus('idle')
    setError(null)
    setConfirmOpen(false)
  }

  // The store knows about a request that outlived this component (the page
  // unmounted and came back mid-upload); it must not be offered a second one.
  const working = status === 'working' || updatingKey === item.key

  const blockedReason = !apiKey
    ? NO_API_KEY_REASON
    : (unavailableReason ??
      (text.trim().length === 0
        ? NO_TEXT_REASON
        : !selectedFileBlob
          ? 'Select a background image first.'
          : null))

  const runUpdate = async () => {
    const videoId = item.videoId
    if (!videoId || !apiKey) return

    const canvas = canvasRef.current
    if (!canvas || !selectedFileBlob) {
      setStatus('error')
      setError('Poster frame preview is not ready.')
      return
    }

    setStatus('working')
    setError(null)
    setUpdating(item.key)

    let bytes: Uint8Array
    try {
      // Repaint before snapshotting: the preview redraw is debounced, so the
      // canvas may lag the text the user just typed.
      await draw(selectedFileBlob, text, template)
      bytes = await exportCanvasJpegUnder(canvas, POSTER_FRAME_MAX_BYTES)
    } catch (renderError) {
      const message =
        renderError instanceof Error
          ? renderError.message
          : 'Could not render the poster frame.'
      logger.error('Poster frame render failed:', renderError)
      setUpdating(null)
      setStatus('error')
      setError(message)
      return
    }

    const outcome = await sendPosterFrameWithRetry(
      bytes,
      payload =>
        setSproutPosterFrame(
          videoId,
          apiKey,
          payload,
          `${posterFrameFileStem(text)}.jpg`
        ),
      posterFrameDelay
    )

    if (!outcome.ok) {
      logger.error('Poster frame upload failed:', outcome.error)
      markFailed(item.key, outcome.error)
      setUpdating(null)
      setStatus('error')
      setError(outcome.error)
      return
    }

    // Sprout is the irreversible step: a failed read-back still counts as
    // success, and the version bump alone makes the pane reload.
    let frames: string[] | null = null
    try {
      const details = await fetchSproutVideoDetails(videoId, apiKey)
      frames = sproutPosterFrames(details)
    } catch (detailsError) {
      logger.warn('Could not re-read the Sprout poster frame URL:', detailsError)
    }

    markUpdated(item.key, frames)
    setUpdating(null)
    setStatus('success')
    setError(null)
    toast.success(`Poster frame set on ${item.title ?? videoId}.`)
  }

  /** The Update button: confirmation first when the preference says so. */
  const requestUpdate = () => {
    if (blockedReason !== null || working) return
    if (confirmEach) {
      setConfirmOpen(true)
      return
    }
    void runUpdate()
  }

  const confirmUpdate = async () => {
    setConfirmOpen(false)
    await runUpdate()
  }

  return {
    template,
    setTemplate,
    backgrounds,
    selectedBackground: selectedFilePath,
    setSelectedBackground: selectFile,
    previewImageUrl: selectedFileBlob,
    canvasRef,
    offAspect,
    text,
    textMode: item.textMode,
    setTextMode: (mode: BatchItem['textMode']) => setTextMode(item.key, mode),
    customText: item.customText,
    setCustomText: (value: string) => setCustomText(item.key, value),
    /** One of the preset texts: switches the row to custom text with it. */
    usePresetText: (value: string) => {
      setTextMode(item.key, 'custom')
      setCustomText(item.key, value)
    },
    /** Back to the title, dropping any custom text for this row. */
    resetText: () => {
      setTextMode(item.key, 'title')
      setCustomText(item.key, '')
    },
    confirmEach,
    setConfirmEach,
    confirmOpen,
    setConfirmOpen,
    /** Why Update is unavailable, or null when it can run. */
    blockedReason,
    requestUpdate,
    confirmUpdate,
    retry: runUpdate,
    status,
    /** True while this row's update is in flight, in this mount or an earlier one. */
    working,
    error
  }
}
