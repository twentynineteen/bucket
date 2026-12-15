// Components
/** Page for uploading videos to Sprout Video with progress tracking */
export { default as UploadSprout } from './components/UploadSprout'
/** Page for generating and customizing video poster frames */
export { default as Posterframe } from './components/Posterframe'
/** Page for replacing poster frames on a pasted list of Sprout videos, one at a time */
export { default as BatchPosterframe } from './components/BatchPosterframe'
/** Page for uploading transcripts to Otter.ai integration */
export { default as UploadOtter } from './components/UploadOtter'
/** Picker for choosing which Sprout folder an upload lands in */
export { SproutFolderPicker } from './components/SproutFolderPicker'
/** WBS video-title naming guide shown beside a Sprout upload title field */
export { TitleNamingGuide } from './components/TitleNamingGuide'
/** Settings panel for building the saved folder index that powers search */
export { SproutFolderIndexPanel } from './components/SproutFolderIndexPanel'

// Hooks
/** Hook for managing file upload state, progress, and completion callbacks */
export { useFileUpload } from './hooks/useFileUpload'
/** Hook for listening to Tauri upload progress events with cleanup */
export { useUploadEvents } from './hooks/useUploadEvents'
/** Hook for forcing image cache refresh after posterframe updates */
export { useImageRefresh } from './hooks/useImageRefresh'
/** Hook for Sprout Video API operations -- folder listing, video details, uploads */
export { useSproutVideoApi } from './hooks/useSproutVideoApi'
/** Hook for processing and transforming Sprout Video API responses */
export { useSproutVideoProcessor } from './hooks/useSproutVideoProcessor'
/** Hook for managing the posterframe canvas -- drawing, text overlay, export */
export { usePosterframeCanvas } from './hooks/usePosterframeCanvas'
/** Hook for automatically redrawing the posterframe when inputs change */
export { usePosterframeAutoRedraw } from './hooks/usePosterframeAutoRedraw'
/** Hook for file selection dialog and selected file state management */
export { useFileSelection } from './hooks/useFileSelection'
/** Hook for canvas zoom and pan controls with mouse and keyboard support */
export { useZoomPan } from './hooks/useZoomPan'
/** Hook for preparing a branded poster frame and setting it on Sprout after upload */
export { usePosterFrameForUpload } from './hooks/usePosterFrameForUpload'
/** Hook for listing one level of the Sprout folder tree, rate-limit aware */
export { useSproutFolders } from './hooks/useSproutFolders'
/** Hook resolving the upload destination: session last-used, then default, then root */
export { useSproutFolderSelection } from './hooks/useSproutFolderSelection'
/** Hook owning the saved folder index that makes search cover unopened folders */
export { useSproutFolderIndex } from './hooks/useSproutFolderIndex'
/** Hook validating the stored default folder against the saved index, no requests */
export { useDefaultSproutFolder } from './hooks/useDefaultSproutFolder'
/** Hook driving the transfer that replaces an existing Sprout video's source file (#282) */
export { useReplaceUpload } from './hooks/useReplaceUpload'

// Types (re-export for consumers)
/** Sprout Video upload response with video ID, embed code, and status */
export type { SproutUploadResponse } from './types'
/** Response shape from the Sprout Video folders API endpoint */
export type { GetFoldersResponse } from './types'
/** Sprout Video folder with id, name, and parent hierarchy */
export type { SproutFolder } from './types'
/** Detailed Sprout Video metadata including duration, dimensions, and assets */
export type { SproutVideoDetails } from './types'
/** Outcome of setting a branded poster frame on an uploaded Sprout video */
export type { PosterFrameRunResult } from './types'
/** Which branding template lays a poster frame out - Classic or Rebrand (issue #189) */
export type { PosterframeTemplateId } from './types'
/** Progress of the poster frame step within an upload */
export type { PosterFrameStatus } from './types'
/** Severity of an upload status message -- info, success, or error */
export type { UploadMessageSeverity } from './types'
/** Upload status message carrying severity as typed data rather than sniffed from text */
export type { UploadMessage } from './types'
/** A folder chosen as an upload destination, with its breadcrumb path */
export type { SelectedSproutFolder } from './types'
/** One progress sample, carrying bytes transferred as well as a float percentage */
export type { UploadProgressEvent } from './types'
/** A successful upload, correlated to the operation it belongs to */
export type { UploadCompleteEvent } from './types'
/** A failed upload, correlated to the operation it belongs to */
export type { UploadErrorEvent } from './types'
/** A user-cancelled upload -- a terminal outcome that is not a failure (#225) */
export type { UploadCancelledEvent } from './types'
/** The non-terminal stall warning, raised at half the terminal window (#225) */
export type { UploadStallWarningEvent } from './types'
/** Where a replace transfer is: idle, uploading, cancelling or error (#282) */
export type { ReplaceUploadStatus } from './types'
/** Progress of a replace transfer (#282) */
export type { ReplaceUploadProgress } from './types'
/** How a replace transfer ended: complete, cancelled or error (#282) */
export type { ReplaceUploadResult } from './types'

// Sprout Video helpers (consolidated from Trello/useCardPosterFrame, #308)
/** Resolves the Sprout video ID from a VideoLink's stored id or URL */
export { resolveSproutVideoId } from './internal/sproutVideoHelpers'
/** Unavailability reason when a link has no Sprout video ID */
export { NO_SPROUT_ID_REASON } from './internal/sproutVideoHelpers'
/** Unavailability reason when the Sprout Video API key is not configured */
export { NO_API_KEY_REASON } from './internal/sproutVideoHelpers'

// Formatting
/** Renders a transfer byte count in the decimal units the backend messages use */
export { formatTransferredBytes } from './internal/formatTransferredBytes'

// Validation
/** Whether a title contains a colon - the sole hard block on Sprout titles */
export { hasColon } from './internal/namingConventions'

// Font path (shared with Motion, issue #167)
/** Full path to the poster frame font (Cabrito.otf) - single source of the path */
export { posterFrameFontPath } from './api'
