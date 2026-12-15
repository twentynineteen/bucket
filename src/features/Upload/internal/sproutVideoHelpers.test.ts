/**
 * Sprout Video helpers: which poster frame a video is using.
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

describe('sproutPosterFrames', () => {
  it('keeps every frame in the order Sprout holds them', () => {
    const frames = ['https://cdn/start.jpg', 'https://cdn/custom.jpg']
    expect(sproutPosterFrames(details({ assets: { poster_frames: frames } }))).toEqual(
      frames
    )
    expect(sproutPosterFrames(details({}))).toEqual([])
  })
})

describe('currentPosterFrameUrl', () => {
  it('returns the last frame, where an uploaded poster frame lands', () => {
    expect(
      currentPosterFrameUrl(
        details({
          assets: { poster_frames: ['https://cdn/start.jpg', 'https://cdn/custom.jpg'] }
        })
      )
    ).toBe('https://cdn/custom.jpg')
  })

  it('returns null when the video has no poster frames yet', () => {
    expect(currentPosterFrameUrl(details({}))).toBeNull()
  })
})
