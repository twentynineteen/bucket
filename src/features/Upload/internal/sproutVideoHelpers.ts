/**
 * Sprout Video helpers shared across features that work with video links.
 *
 * Consolidates `resolveSproutVideoId` and the unavailability reason strings
 * that were previously duplicated in Trello/useCardPosterFrame and
 * Upload/usePosterframeSproutUpload (#308).
 */
import type { VideoLink } from '@features/Baker'
import type { SproutVideoDetails } from '@shared/types'
import { sproutVideoIdFromUrl } from '@shared/utils'

export const NO_SPROUT_ID_REASON =
  'No Sprout video ID could be determined from this link.'

export const NO_API_KEY_REASON =
  'Sprout Video API key not configured. Go to Settings to add it.'

/**
 * The Sprout id a poster frame can be set against: the stored one, or one
 * derived from the link's own URL for links added before the id was captured
 * (B2.1-B2.2). Shared with the replace action (#282), which has the same need.
 */
export function resolveSproutVideoId(videoLink: VideoLink): string | null {
  return videoLink.sproutVideoId?.trim() || sproutVideoIdFromUrl(videoLink.url)
}

export interface SproutPosterFrames {
  /** Every frame Sprout holds for the video, in Sprout's order. */
  posterFrameUrls: string[]
  /** Index of the frame Sprout shows, or null when it has none. */
  selectedPosterFrameIndex: number | null
}

/**
 * The poster frames Sprout holds for a video and which one it shows.
 * `poster_frames` lists every frame, auto-generated ones first, so the first
 * entry is a frame from the start of the video rather than the chosen one;
 * `selected_poster_frame_number` says which entry is in use. An index that is
 * missing or out of range falls back to the first entry.
 */
export function sproutPosterFrames(details: SproutVideoDetails): SproutPosterFrames {
  const posterFrameUrls = details.assets?.poster_frames ?? []
  if (posterFrameUrls.length === 0) {
    return { posterFrameUrls, selectedPosterFrameIndex: null }
  }
  const index = details.selected_poster_frame_number
  const valid =
    typeof index === 'number' &&
    Number.isInteger(index) &&
    index >= 0 &&
    index < posterFrameUrls.length
  return { posterFrameUrls, selectedPosterFrameIndex: valid ? index : 0 }
}

/** The poster frame Sprout is showing for a video, null when it has none. */
export function currentPosterFrameUrl(details: SproutVideoDetails): string | null {
  const { posterFrameUrls, selectedPosterFrameIndex } = sproutPosterFrames(details)
  if (selectedPosterFrameIndex === null) return null
  return posterFrameUrls[selectedPosterFrameIndex] || null
}
