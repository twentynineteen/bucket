/**
 * usePosterFrameForUpload (Issue #140)
 *
 * Prepares a branded poster frame alongside a Baker video upload and pushes
 * it to Sprout Video once the upload completes. Owns the remembered
 * preferences, the background/text state driving the dialog preview, and the
 * retry policy for the Sprout request.
 */

import { logger, titleToPosterFrameText } from '@shared/utils'
import { useCallback, useRef, useState } from 'react'
import {
  fetchSproutVideoDetails,
  savePosterFrameCopy,
  setSproutPosterFrame
} from '../api'
import {
  exportCanvasJpegUnder,
  POSTER_FRAME_MAX_BYTES,
  posterFrameDelay,
  posterFrameFileStem,
  sendPosterFrameWithRetry
} from '../internal/posterFrame'
import { currentPosterFrameUrl } from '../internal/sproutVideoHelpers'
import type { PosterFrameRunResult, PosterFrameStatus } from '../types'
import { usePosterframeSource } from './usePosterframeSource'

const PREFS_KEY = 'posterframe-upload-preferences'

interface PosterFramePreferences {
  enabled: boolean
  saveCopy: boolean
}

const DEFAULT_PREFERENCES: PosterFramePreferences = { enabled: false, saveCopy: false }

function loadPreferences(): PosterFramePreferences {
  try {
    const stored = localStorage.getItem(PREFS_KEY)
    if (!stored) return DEFAULT_PREFERENCES

    const parsed = JSON.parse(stored) as Partial<PosterFramePreferences>
    return {
      enabled: parsed.enabled === true,
      saveCopy: parsed.saveCopy === true
    }
  } catch (error) {
    logger.warn('Failed to load poster frame preferences:', error)
    return DEFAULT_PREFERENCES
  }
}

function savePreferences(preferences: PosterFramePreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(preferences))
  } catch (error) {
    logger.warn('Failed to save poster frame preferences:', error)
  }
}

export interface UsePosterFrameForUploadOptions {
  /** Project the video belongs to — destination for the optional local copy */
  projectPath: string
  /** Current Video Title field, which the poster frame text follows */
  videoTitle: string
}

export function usePosterFrameForUpload({
  projectPath,
  videoTitle
}: UsePosterFrameForUploadOptions) {
  const [preferences, setPreferences] = useState<PosterFramePreferences>(loadPreferences)
  // null means "still following the Video Title" (B3.5); any string is the
  // user's own text, which the title no longer overwrites (B3.6).
  const [ownText, setOwnText] = useState<string | null>(null)
  const [status, setStatus] = useState<PosterFrameStatus>('idle')
  const [error, setError] = useState<string | null>(null)

  const lastRunRef = useRef<{ videoId: string; apiKey: string } | null>(null)

  const text = ownText ?? titleToPosterFrameText(videoTitle)

  // The frame itself (template, folder, background, canvas, font) comes from
  // the hook every poster frame surface shares; this hook adds only where
  // the frame goes.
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
    unavailableReason,
    available
  } = usePosterframeSource(text)

  const setEnabled = useCallback((enabled: boolean) => {
    setPreferences(current => {
      const next = { ...current, enabled }
      savePreferences(next)
      return next
    })
  }, [])

  const setSaveCopy = useCallback((saveCopy: boolean) => {
    setPreferences(current => {
      const next = { ...current, saveCopy }
      savePreferences(next)
      return next
    })
  }, [])

  const setText = useCallback((value: string) => {
    setOwnText(value)
  }, [])

  const setSelectedBackground = useCallback(
    (path: string) => {
      selectFile(path)
    },
    [selectFile]
  )

  const reset = useCallback(() => {
    setStatus('idle')
    setError(null)
    setOwnText(null)
    lastRunRef.current = null
  }, [])

  /**
   * Sends the current poster frame to Sprout, retrying only failures that
   * another identical attempt could survive (B5.4, B5.5). Sprout's response
   * is read back so the caller can store the branded thumbnail (B6.1).
   */
  const runFor = useCallback(
    async (videoId: string, apiKey: string): Promise<PosterFrameRunResult> => {
      lastRunRef.current = { videoId, apiKey }
      setStatus('working')
      setError(null)

      const canvas = canvasRef.current
      if (!canvas || !selectedFileBlob) {
        const message = 'Poster frame preview is not ready.'
        setStatus('error')
        setError(message)
        return { ok: false, posterFrameUrl: null, error: message }
      }

      let bytes: Uint8Array
      try {
        // The preview redraw is debounced, so repaint before snapshotting to
        // be certain the export matches what the user just typed. The export
        // compresses down to Sprout's limit and throws before any request is
        // made if even the quality floor cannot fit it (#189 B5.2, B5.3).
        await draw(selectedFileBlob, text, template)
        bytes = await exportCanvasJpegUnder(canvas, POSTER_FRAME_MAX_BYTES)
      } catch (renderError) {
        const message =
          renderError instanceof Error
            ? renderError.message
            : 'Could not render the poster frame'
        logger.error('Poster frame render failed:', renderError)
        setStatus('error')
        setError(message)
        return { ok: false, posterFrameUrl: null, error: message }
      }

      const fileStem = posterFrameFileStem(text)

      // The retry policy itself lives in internal/posterFrame so this flow and
      // the Posterframe page's upload action share one copy of it (#142).
      const outcome = await sendPosterFrameWithRetry(
        bytes,
        payload => setSproutPosterFrame(videoId, apiKey, payload, `${fileStem}.jpg`),
        posterFrameDelay
      )

      if (!outcome.ok) {
        logger.error('Poster frame upload failed:', outcome.error)
        setStatus('error')
        setError(outcome.error)
        return { ok: false, posterFrameUrl: null, error: outcome.error }
      }

      // A failed local copy must not sink an accepted poster frame (B7.5).
      if (preferences.saveCopy) {
        try {
          await savePosterFrameCopy(projectPath, fileStem, bytes)
        } catch (copyError) {
          logger.warn('Could not save the local poster frame copy:', copyError)
        }
      }

      let posterFrameUrl: string | null = null
      try {
        const details = await fetchSproutVideoDetails(videoId, apiKey)
        posterFrameUrl = currentPosterFrameUrl(details)
      } catch (detailsError) {
        logger.warn('Could not re-read the Sprout poster frame URL:', detailsError)
      }

      setStatus('success')
      setError(null)
      return { ok: true, posterFrameUrl, error: null }
    },
    [canvasRef, draw, preferences.saveCopy, projectPath, selectedFileBlob, template, text]
  )

  const retry = useCallback(async (): Promise<PosterFrameRunResult> => {
    const last = lastRunRef.current
    if (!last) {
      return { ok: false, posterFrameUrl: null, error: 'Nothing to retry' }
    }
    return runFor(last.videoId, last.apiKey)
  }, [runFor])

  return {
    available,
    unavailableReason,
    enabled: preferences.enabled,
    setEnabled,
    backgrounds,
    selectedBackground: selectedFilePath,
    setSelectedBackground,
    template,
    setTemplate,
    offAspect,
    text,
    setText,
    previewImageUrl: selectedFileBlob,
    canvasRef,
    saveCopy: preferences.saveCopy,
    setSaveCopy,
    status,
    error,
    run: runFor,
    retry,
    reset
  }
}
