/**
 * The batch store: the wizard walks only the rows that loaded, verdicts stick,
 * and a finished batch can be reopened on one row.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { selectCurrentItem, useBatchPosterframeStore } from './useBatchPosterframeStore'

const store = useBatchPosterframeStore

function stageTwoReadyRows() {
  store.getState().setInput('abc123\ndef456\njunk!')
  store.getState().stage()
  store.getState().markFetched('abc123', {
    title: 'IB - Video 1',
    posterFrameUrl: 'https://cdn/abc.jpg'
  })
  store.getState().markFetched('def456', { title: 'IB - Video 2', posterFrameUrl: null })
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

    store.getState().markFetched('abc123', { title: 'One', posterFrameUrl: null })
    store.getState().markFetched('def456', { title: 'Two', posterFrameUrl: null })
    store.getState().markFetchFailed('ghi789', 'API returned error: 404')
    store.getState().start()

    expect(store.getState().phase).toBe('wizard')
    expect(store.getState().wizardKeys).toEqual(['abc123', 'def456'])
    expect(selectCurrentItem(store.getState())?.title).toBe('One')
  })

  it('does not start with nothing loaded', () => {
    store.getState().setInput('junk!')
    store.getState().stage()
    store.getState().start()
    expect(store.getState().phase).toBe('staging')
  })

  it('a retried fetch goes back to loading and a late result cannot resurrect a row', () => {
    store.getState().setInput('abc123')
    store.getState().stage()
    store.getState().markFetchFailed('abc123', 'boom')
    store.getState().retryFetch('abc123')
    expect(store.getState().items[0].status).toBe('loading')

    store.getState().markFetched('abc123', { title: 'One', posterFrameUrl: null })
    store.getState().start()
    store.getState().markUpdated('abc123', null)
    store.getState().markFetched('abc123', { title: 'Stale', posterFrameUrl: null })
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
    store.getState().markUpdated('abc123', 'https://cdn/new.jpg')
    store.getState().skip()
    expect(store.getState().items[0].status).toBe('updated')
  })

  it('an update keeps the URL on file when the read-back gave none, and always moves the version on', () => {
    stageTwoReadyRows()
    store.getState().start()
    const fetchedVersion = store.getState().items[0].posterFrameVersion
    expect(fetchedVersion).toBeGreaterThan(0)

    vi.spyOn(Date, 'now').mockReturnValue(fetchedVersion + 1000)
    store.getState().markUpdated('abc123', null)
    expect(store.getState().items[0]).toMatchObject({
      status: 'updated',
      posterFrameUrl: 'https://cdn/abc.jpg',
      posterFrameVersion: fetchedVersion + 1000
    })

    vi.spyOn(Date, 'now').mockReturnValue(fetchedVersion + 2000)
    store.getState().markUpdated('abc123', 'https://cdn/changed.jpg')
    expect(store.getState().items[0]).toMatchObject({
      posterFrameUrl: 'https://cdn/changed.jpg',
      posterFrameVersion: fetchedVersion + 2000
    })
  })

  it('a verdict landing on a re-pasted row that has not loaded is ignored', () => {
    stageTwoReadyRows()
    store.getState().start()
    store.getState().reset()
    store.getState().setInput('abc123')
    store.getState().stage()

    store.getState().markUpdated('abc123', 'https://cdn/late.jpg')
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
