/**
 * Sprout Video helpers: which poster frame a video is showing.
 */

import type { SproutVideoDetails } from '@shared/types'
import { describe, expect, it } from 'vitest'
import { currentPosterFrameUrl, sproutPosterFrames } from './sproutVideoHelpers'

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

describe('sproutPosterFrames', () => {
  it('keeps every frame in order and points at the selected one', () => {
    expect(
      sproutPosterFrames(
        details({
          assets: { poster_frames: ['https://cdn/start.jpg', 'https://cdn/custom.jpg'] },
          selected_poster_frame_number: 1
        })
      )
    ).toEqual({
      posterFrameUrls: ['https://cdn/start.jpg', 'https://cdn/custom.jpg'],
      selectedPosterFrameIndex: 1
    })
  })

  it('falls back to the first frame for a missing index, and to none when there are no frames', () => {
    expect(
      sproutPosterFrames(
        details({ assets: { poster_frames: ['https://cdn/start.jpg'] } })
      ).selectedPosterFrameIndex
    ).toBe(0)
    expect(sproutPosterFrames(details({ selected_poster_frame_number: 0 }))).toEqual({
      posterFrameUrls: [],
      selectedPosterFrameIndex: null
    })
  })
})
