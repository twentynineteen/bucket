/**
 * Batch poster frame helpers: what a pasted list turns into, and the text
 * each frame carries.
 */

import { describe, expect, it } from 'vitest'
import {
  describeFetchError,
  parseBatchInput,
  posterFrameDisplayUrl,
  posterFrameText,
  shownPosterFrameUrl,
  stepPosterFrameIndex,
  summariseBatch,
  type BatchItem
} from './batchPosterframe'

function item(overrides: Partial<BatchItem>): BatchItem {
  return {
    key: 'abc123',
    raw: 'abc123',
    videoId: 'abc123',
    title: null,
    posterFrameUrls: [],
    selectedPosterFrameIndex: null,
    posterFrameIndex: 0,
    posterFrameVersion: 0,
    status: 'ready',
    error: null,
    textMode: 'title',
    customText: '',
    ...overrides
  }
}

describe('parseBatchInput', () => {
  it('splits on commas and newlines and accepts ids and both Sprout URL forms', () => {
    const rows = parseBatchInput(
      'abc123, def456\nhttps://sproutvideo.com/videos/ghi789\n\nhttps://videos.sproutvideo.com/embed/jkl012/token'
    )

    expect(rows.map(row => row.videoId)).toEqual(['abc123', 'def456', 'ghi789', 'jkl012'])
    expect(rows.every(row => row.status === 'loading')).toBe(true)
  })

  it('drops a video pasted twice, even once as a URL and once as an id', () => {
    const rows = parseBatchInput('abc123\nhttps://sproutvideo.com/videos/abc123\nabc123')

    expect(rows).toHaveLength(1)
  })

  it('keeps an unrecognised token as an invalid row instead of losing it', () => {
    const rows = parseBatchInput('abc123\nhttps://youtube.com/watch?v=x\nnot a video!')

    expect(rows.map(row => [row.raw, row.status])).toEqual([
      ['abc123', 'loading'],
      ['https://youtube.com/watch?v=x', 'invalid'],
      ['not a video!', 'invalid']
    ])
    expect(rows[1].videoId).toBeNull()
  })

  it('returns nothing for blank input', () => {
    expect(parseBatchInput('  \n , \n')).toEqual([])
  })
})

describe('posterFrameText', () => {
  it('uses the part of the title after the last spaced hyphen', () => {
    expect(posterFrameText(item({ title: 'IB123 - D Mills - Video 1' }))).toBe('Video 1')
  })

  it('uses the custom text when the row is in custom mode', () => {
    expect(
      posterFrameText(
        item({ title: 'IB123 - Introduction', textMode: 'custom', customText: 'Welcome' })
      )
    ).toBe('Welcome')
  })

  it('is empty while the title is unknown', () => {
    expect(posterFrameText(item({ title: null }))).toBe('')
  })
})

describe('posterFrameDisplayUrl', () => {
  it('leaves the first fetched URL alone and busts the cache after an update', () => {
    expect(posterFrameDisplayUrl('https://cdn/x.jpg', 0)).toBe('https://cdn/x.jpg')
    expect(posterFrameDisplayUrl('https://cdn/x.jpg', 2)).toBe('https://cdn/x.jpg?v=2')
    expect(posterFrameDisplayUrl('https://cdn/x.jpg?s=1', 1)).toBe(
      'https://cdn/x.jpg?s=1&v=1'
    )
  })
})

describe('summariseBatch', () => {
  it('counts verdicts and treats unreached ready rows as pending', () => {
    expect(
      summariseBatch([
        item({ key: 'a', status: 'updated' }),
        item({ key: 'b', status: 'skipped' }),
        item({ key: 'c', status: 'failed' }),
        item({ key: 'd', status: 'ready' }),
        item({ key: 'e', status: 'invalid' })
      ])
    ).toEqual({ updated: 1, skipped: 1, failed: 1, pending: 1 })
  })
})

describe('describeFetchError', () => {
  it('shows the bare string the Tauri command rejects with, and falls back for an empty one', () => {
    expect(describeFetchError('API returned error: 404 Not Found')).toBe(
      'API returned error: 404 Not Found'
    )
    expect(describeFetchError('')).toBe('Could not fetch this video from Sprout.')
  })
})

describe('shownPosterFrameUrl', () => {
  it('is the frame at the pane index, or null when the row has none', () => {
    const frames = ['https://cdn/start.jpg', 'https://cdn/custom.jpg']
    expect(
      shownPosterFrameUrl(item({ posterFrameUrls: frames, posterFrameIndex: 1 }))
    ).toBe('https://cdn/custom.jpg')
    expect(shownPosterFrameUrl(item({}))).toBeNull()
  })
})

describe('stepPosterFrameIndex', () => {
  it('wraps at both ends and stays put with nothing to step through', () => {
    expect(stepPosterFrameIndex(0, 1, 3)).toBe(1)
    expect(stepPosterFrameIndex(2, 1, 3)).toBe(0)
    expect(stepPosterFrameIndex(0, -1, 3)).toBe(2)
    expect(stepPosterFrameIndex(0, 1, 0)).toBe(0)
  })
})
