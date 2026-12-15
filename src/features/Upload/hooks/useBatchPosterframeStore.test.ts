/**
 * The batch store: the wizard walks only the rows that loaded, verdicts stick,
 * and a finished batch can be reopened on one row.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { selectCurrentItem, useBatchPosterframeStore } from './useBatchPosterframeStore'

const store = useBatchPosterframeStore

const NO_FRAMES = { posterFrameUrls: [], selectedPosterFrameIndex: null }

function stageTwoReadyRows() {
  store.getState().setInput('abc123\ndef456\njunk!')
  store.getState().stage()
  store.getState().markFetched('abc123', {
    title: 'IB - Video 1',
    posterFrameUrls: ['https://cdn/abc-start.jpg', 'https://cdn/abc.jpg'],
    selectedPosterFrameIndex: 1
  })
  store.getState().markFetched('def456', { title: 'IB - Video 2', ...NO_FRAMES })
}

describe('useBatchPosterframeStore', () => {
  beforeEach(() => {
    store.getState().reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('stages the pasted input and walks only the rows that loaded', () => {
    store.getState().setInput('abc123\ndef456\nghi789\njunk!')
    store.getState().stage()
    expect(store.getState().phase).toBe('staging')
    expect(store.getState().items).toHaveLength(4)

    store.getState().markFetched('abc123', { title: 'One', ...NO_FRAMES })
    store.getState().markFetched('def456', { title: 'Two', ...NO_FRAMES })
    store.getState().markFetchFailed('ghi789', 'API returned error: 404')
    store.getState().start()

    expect(store.getState().phase).toBe('wizard')
    expect(store.getState().wizardKeys).toEqual(['abc123', 'def456'])
    expect(selectCurrentItem(store.getState())?.title).toBe('One')
  })

  it('a retried fetch goes back to loading and a late result cannot resurrect a row', () => {
    store.getState().setInput('abc123')
    store.getState().stage()
    store.getState().markFetchFailed('abc123', 'boom')
    store.getState().retryFetch('abc123')
    expect(store.getState().items[0].status).toBe('loading')

    store.getState().markFetched('abc123', { title: 'One', ...NO_FRAMES })
    store.getState().start()
    store.getState().markUpdated('abc123', null)
    store.getState().markFetched('abc123', { title: 'Stale', ...NO_FRAMES })
    expect(store.getState().items[0].status).toBe('updated')
    expect(store.getState().items[0].title).toBe('One')
  })

  it('skip records a verdict and advances; next past the last row ends on the summary', () => {
    stageTwoReadyRows()
    store.getState().start()

    store.getState().skip()
    expect(store.getState().items[0].status).toBe('skipped')
    expect(store.getState().currentIndex).toBe(1)

    store.getState().back()
    expect(store.getState().currentIndex).toBe(0)

    store.getState().next()
    store.getState().next()
    expect(store.getState().phase).toBe('summary')
  })

  it('skip never downgrades an updated row', () => {
    stageTwoReadyRows()
    store.getState().start()
    store.getState().markUpdated('abc123', null)
    store.getState().skip()
    expect(store.getState().items[0].status).toBe('updated')
  })

  it('the pane starts on the frame Sprout selected and steps through the rest, wrapping', () => {
    stageTwoReadyRows()
    expect(store.getState().items[0].posterFrameIndex).toBe(1)

    store.getState().stepPosterFrame('abc123', 1)
    expect(store.getState().items[0].posterFrameIndex).toBe(0)
    store.getState().stepPosterFrame('abc123', -1)
    expect(store.getState().items[0].posterFrameIndex).toBe(1)

    // A row without frames has nowhere to go.
    store.getState().stepPosterFrame('def456', 1)
    expect(store.getState().items[1].posterFrameIndex).toBe(0)
  })

  it('an update keeps the frames on file when the read-back gave none, and always moves the version on', () => {
    stageTwoReadyRows()
    store.getState().start()
    store.getState().stepPosterFrame('abc123', 1)
    const fetchedVersion = store.getState().items[0].posterFrameVersion
    expect(fetchedVersion).toBeGreaterThan(0)

    vi.spyOn(Date, 'now').mockReturnValue(fetchedVersion + 1000)
    store.getState().markUpdated('abc123', null)
    expect(store.getState().items[0]).toMatchObject({
      status: 'updated',
      posterFrameUrls: ['https://cdn/abc-start.jpg', 'https://cdn/abc.jpg'],
      posterFrameIndex: 0,
      posterFrameVersion: fetchedVersion + 1000
    })

    vi.spyOn(Date, 'now').mockReturnValue(fetchedVersion + 2000)
    // A read-back puts the pane back on the frame Sprout now shows.
    store.getState().markUpdated('abc123', {
      posterFrameUrls: ['https://cdn/abc-start.jpg', 'https://cdn/changed.jpg'],
      selectedPosterFrameIndex: 1
    })
    expect(store.getState().items[0]).toMatchObject({
      posterFrameUrls: ['https://cdn/abc-start.jpg', 'https://cdn/changed.jpg'],
      posterFrameIndex: 1,
      posterFrameVersion: fetchedVersion + 2000
    })
  })

  it('a verdict landing on a re-pasted row that has not loaded is ignored', () => {
    stageTwoReadyRows()
    store.getState().start()
    store.getState().reset()
    store.getState().setInput('abc123')
    store.getState().stage()

    store.getState().markUpdated('abc123', {
      posterFrameUrls: ['https://cdn/late.jpg'],
      selectedPosterFrameIndex: 0
    })
    store.getState().markFailed('abc123', 'late failure')
    expect(store.getState().items[0]).toMatchObject({ status: 'loading', error: null })
  })

  it('retries every failed fetch at once', () => {
    store.getState().setInput('abc123\ndef456')
    store.getState().stage()
    store.getState().markFetchFailed('abc123', 'boom')
    store.getState().markFetchFailed('def456', 'boom')
    store.getState().retryFailedFetches()
    expect(store.getState().items.map(item => item.status)).toEqual([
      'loading',
      'loading'
    ])
  })

  it('custom text starts from the derived title and stays with its own row', () => {
    stageTwoReadyRows()
    store.getState().setTextMode('abc123', 'custom')
    expect(store.getState().items[0].customText).toBe('Video 1')

    store.getState().setCustomText('abc123', 'Intro')
    expect(store.getState().items[0].customText).toBe('Intro')
    expect(store.getState().items[1]).toMatchObject({ textMode: 'title', customText: '' })
  })

  it('reopens the wizard on one row from the summary, and reset clears everything', () => {
    stageTwoReadyRows()
    store.getState().start()
    store.getState().markFailed('def456', 'HTTP 413')
    store.getState().next()
    store.getState().next()
    expect(store.getState().phase).toBe('summary')

    store.getState().reopen('def456')
    expect(store.getState().phase).toBe('wizard')
    expect(selectCurrentItem(store.getState())?.key).toBe('def456')

    store.getState().reset()
    expect(store.getState()).toMatchObject({ phase: 'input', input: '', items: [] })
  })
})
