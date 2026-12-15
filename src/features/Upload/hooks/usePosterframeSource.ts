/**
 * usePosterframeSource
 *
 * Everything a branded poster frame is made from, before any video is
 * involved: the shared Classic/Rebrand choice, that template's background
 * folder, the selected background, the canvas it is painted on, and the
 * font check. One hook so the fixes that live here (#166 B4.1, B6.1, B6.6)
 * reach every surface that renders a frame; the surfaces differ only in
 * where the frame goes afterwards.
 */

import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { posterFrameFontAvailable } from '../api'
import { useBackgroundFolder } from './useBackgroundFolder'
import { useFileSelection } from './useFileSelection'
import { usePosterframeAutoRedraw } from './usePosterframeAutoRedraw'
import { usePosterframeCanvas } from './usePosterframeCanvas'
import { usePosterframeTemplate } from './usePosterframeTemplate'

export const FONT_CHECK_FAILED_REASON =
  'Could not check whether the poster frame font is installed.'
export const FONT_MISSING_REASON =
  'Poster frame text requires Cabrito.otf in ~/Library/Fonts.'

/**
 * @param text The title drawn on the frame; the preview follows it.
 */
export function usePosterframeSource(text: string) {
  const { template, setTemplate } = usePosterframeTemplate()

  // The folder hook reports its own reason, already worded with the path in
  // it (issue #166 B6.1).
  const { files: backgrounds, reason: folderReason } = useBackgroundFolder(template)
  const { selectedFilePath, selectedFileBlob, selectFile, clearSelection } =
    useFileSelection()
  const { canvasRef, draw, offAspect } = usePosterframeCanvas()

  const {
    data: fontAvailable,
    isPending: fontCheckPending,
    isError: fontCheckFailed
  } = useQuery({
    queryKey: ['posterframe', 'font-available'],
    queryFn: posterFrameFontAvailable,
    staleTime: Infinity,
    // A missing font file is as deterministic as a missing folder, so retrying
    // only delays the message (issue #166 B6.6).
    retry: false
  })

  // Keep the preview in step with the chosen background, text and template.
  usePosterframeAutoRedraw({
    draw,
    imageUrl: selectedFileBlob,
    title: text,
    templateId: template
  })

  // Default to the first background in the folder (B2.2).
  useEffect(() => {
    if (!selectedFilePath && backgrounds.length > 0) {
      selectFile(backgrounds[0])
    }
  }, [backgrounds, selectedFilePath, selectFile])

  // Never hold a selection the folder no longer offers, or the surface reports
  // itself unavailable while still carrying a background (issue #166 B4.1).
  useEffect(() => {
    if (selectedFilePath && !backgrounds.includes(selectedFilePath)) {
      clearSelection()
    }
  }, [backgrounds, selectedFilePath, clearSelection])

  // The folder's own state first, including which of "not configured",
  // "cannot read" and "no images" applies. Font problems are reported only
  // once the folder is known to be fine, and neither is claimed while its own
  // check is in flight.
  const unavailableReason =
    folderReason ??
    (fontCheckFailed
      ? FONT_CHECK_FAILED_REASON
      : fontCheckPending
        ? null
        : !fontAvailable
          ? FONT_MISSING_REASON
          : null)

  const available =
    unavailableReason === null && fontAvailable === true && backgrounds.length > 0

  return {
    template,
    setTemplate,
    backgrounds,
    selectedFilePath,
    selectedFileBlob,
    selectFile,
    canvasRef,
    draw,
    offAspect,
    /** Why no frame can be produced right now, or null. */
    unavailableReason,
    /** Folder and font both fine, with at least one background to pick. */
    available
  }
}
