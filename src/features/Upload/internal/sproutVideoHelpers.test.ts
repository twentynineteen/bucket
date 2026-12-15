/**
 * Sprout Video helpers: which poster frame a video is showing.
 */

import type { SproutVideoDetails } from '@shared/types'
import { describe, expect, it } from 'vitest'
import { currentPosterFrameUrl } from './sproutVideoHelpers'

function details(overrides: Partial<SproutVideoDetails>): SproutVideoDetails {
  return {
    id: 'abc123',
    title: 'IB123 - D Mills - Video 1',
    duration: 1,
    created_at: '',
    assets: { poster_frames: [] },
    ...overrides
  }
}

describe('currentPosterFrameUrl', () => {
  it('returns the frame Sprout has selected, not the first auto-generated one', () => {
    expect(
      currentPosterFrameUrl(
        details({
          assets: { poster_frames: ['https://cdn/start.jpg', 'https://cdn/custom.jpg'] },
          selected_poster_frame_number: 1
        })
      )
    ).toBe('https://cdn/custom.jpg')
  })

  it('falls back to the first frame when the index is missing or out of range', () => {
    const frames = ['https://cdn/start.jpg', 'https://cdn/custom.jpg']
    expect(currentPosterFrameUrl(details({ assets: { poster_frames: frames } }))).toBe(
      'https://cdn/start.jpg'
    )
    expect(
      currentPosterFrameUrl(
        details({
          assets: { poster_frames: frames },
          selected_poster_frame_number: null
        })
      )
    ).toBe('https://cdn/start.jpg')
    expect(
      currentPosterFrameUrl(
        details({
          assets: { poster_frames: frames },
          selected_poster_frame_number: 7
        })
      )
    ).toBe('https://cdn/start.jpg')
  })

  it('returns null when the video has no poster frames yet', () => {
    expect(currentPosterFrameUrl(details({ selected_poster_frame_number: 0 }))).toBeNull()
  })
})
