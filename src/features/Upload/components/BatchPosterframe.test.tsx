/**
 * Batch poster frame editor - the journey from a pasted list to a checked
 * batch. Tauri I/O is mocked at api.ts; the canvas hooks are mocked because
 * jsdom cannot paint.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  fetchSproutVideoDetails,
  openExternalUrl,
  posterFrameFontAvailable,
  setSproutPosterFrame
} from '../api'
import { useBackgroundFolder } from '../hooks/useBackgroundFolder'
import { useBatchPosterframeStore } from '../hooks/useBatchPosterframeStore'
import { useFileSelection } from '../hooks/useFileSelection'
import { usePosterframeTemplate } from '../hooks/usePosterframeTemplate'
import { exportCanvasJpegUnder } from '../internal/posterFrame'
import BatchPosterframe from './BatchPosterframe'

vi.mock('../hooks/useBackgroundFolder', () => ({ useBackgroundFolder: vi.fn() }))
vi.mock('../hooks/useFileSelection', () => ({ useFileSelection: vi.fn() }))
vi.mock('../hooks/usePosterframeTemplate', () => ({ usePosterframeTemplate: vi.fn() }))
vi.mock('../hooks/usePosterframeAutoRedraw', () => ({
  usePosterframeAutoRedraw: vi.fn()
}))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const canvasHook = vi.hoisted(() => ({
  canvasRef: { current: {} as HTMLCanvasElement },
  draw: vi.fn().mockResolvedValue(undefined),
  fontStatus: 'loaded',
  offAspect: false
}))
vi.mock('../hooks/usePosterframeCanvas', () => ({
  usePosterframeCanvas: () => canvasHook
}))

// The JPEG encode needs canvas.toBlob; the retry backoff is neutralised so a
// terminal failure test does not wait on real timers.
vi.mock('../internal/posterFrame', async importOriginal => {
  const actual = await importOriginal<typeof import('../internal/posterFrame')>()
  return {
    ...actual,
    exportCanvasJpegUnder: vi.fn(),
    posterFrameDelay: vi.fn(async () => undefined)
  }
})

vi.mock('@shared/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@shared/hooks')>()
  return {
    ...actual,
    useBreadcrumb: vi.fn(),
    useSproutVideoApiKey: vi.fn(() => ({
      apiKey: 'sprout-key',
      isLoading: false,
      error: null
    }))
  }
})

vi.mock('../api', () => ({
  fetchSproutVideoDetails: vi.fn(),
  setSproutPosterFrame: vi.fn(),
  openExternalUrl: vi.fn(async () => undefined),
  // mockReset runs before every test, so the implementation is given here.
  posterFrameFontAvailable: vi.fn(async () => true)
}))

const TITLES: Record<string, string> = {
  abc123: 'IB123 - D Mills - Video 1',
  def456: 'IB123 - D Mills - Video 2'
}

function renderPage() {
  vi.mocked(useBackgroundFolder).mockReturnValue({
    files: ['/backgrounds/a.jpg'],
    status: 'ready',
    reason: null,
    folderInUse: '/backgrounds',
    defaultFolder: '/backgrounds',
    isSessionOverride: false,
    isLoading: false,
    loadFolder: vi.fn(),
    useDefaultFolder: vi.fn(),
    currentFolder: '/backgrounds'
  })
  vi.mocked(useFileSelection).mockReturnValue({
    selectedFilePath: '/backgrounds/a.jpg',
    selectedFileBlob: 'blob:preview',
    isLoading: false,
    selectFile: vi.fn(),
    clearSelection: vi.fn()
  })
  vi.mocked(usePosterframeTemplate).mockReturnValue({
    template: 'classic',
    setTemplate: vi.fn()
  })

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <BatchPosterframe />
    </QueryClientProvider>
  )
}

async function stageTwoVideos(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('textbox', { name: /sprout video ids or urls/i }))
  await user.paste('abc123\nhttps://sproutvideo.com/videos/def456')
  await user.click(screen.getByRole('button', { name: /load videos/i }))
  await screen.findByText(TITLES.abc123)
  await screen.findByText(TITLES.def456)
}

describe('BatchPosterframe', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    useBatchPosterframeStore.getState().reset()
    vi.mocked(fetchSproutVideoDetails).mockImplementation(async (videoId: string) => ({
      id: videoId,
      title: TITLES[videoId] ?? videoId,
      duration: 1,
      created_at: '',
      // The first entry is the auto-generated frame; an upload lands last, and
      // the last is the one the pane must load.
      assets: {
        poster_frames: [`https://cdn/${videoId}-start.jpg`, `https://cdn/${videoId}.jpg`]
      }
    }))
    vi.mocked(setSproutPosterFrame).mockResolvedValue(undefined)
    vi.mocked(posterFrameFontAvailable).mockResolvedValue(true)
    vi.mocked(exportCanvasJpegUnder).mockResolvedValue(new Uint8Array([1, 2, 3]))
  })

  it('stages the pasted list: fetches each video once, dedupes, and keeps junk visible', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('textbox', { name: /sprout video ids or urls/i }))
    await user.paste(
      'abc123, abc123\nhttps://sproutvideo.com/videos/def456\nnot a video!'
    )
    expect(
      screen.getByText(/2 videos found, 1 entry not recognised/i)
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /load videos/i }))

    expect(await screen.findByText(TITLES.abc123)).toBeInTheDocument()
    expect(await screen.findByText(TITLES.def456)).toBeInTheDocument()
    expect(screen.getByText('not a video!')).toBeInTheDocument()
    expect(screen.getByText('Not a Sprout video')).toBeInTheDocument()
    expect(fetchSproutVideoDetails).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('button', { name: /start checking 2 videos/i })).toBeEnabled()
  })

  it('updates one video after confirmation, refreshes the current frame, then moves on', async () => {
    const user = userEvent.setup()
    renderPage()
    await stageTwoVideos(user)
    await user.click(screen.getByRole('button', { name: /start checking/i }))

    expect(screen.getByText('Video 1 of 2')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Poster frame text' })).toHaveValue(
      'Video 1'
    )
    const current = screen.getByRole('img', { name: /current poster frame for/i })
    const fetchedSrc = current.getAttribute('src') ?? ''
    expect(fetchedSrc).toMatch(/^https:\/\/cdn\/abc123\.jpg\?v=\d+$/)

    await user.click(screen.getByRole('button', { name: /update poster frame/i }))
    const dialog = await screen.findByRole('alertdialog')
    expect(
      within(dialog).getByText(/replace the poster frame on sprout/i)
    ).toBeInTheDocument()
    await user.click(
      within(dialog).getByRole('button', { name: /replace poster frame/i })
    )

    await waitFor(() =>
      expect(setSproutPosterFrame).toHaveBeenCalledWith(
        'abc123',
        'sprout-key',
        expect.any(Uint8Array),
        'posterframe-Video_1.jpg'
      )
    )
    expect(
      await screen.findByText(/the current frame has been refreshed/i)
    ).toBeInTheDocument()
    // Sprout reuses the asset URL, so only a changed query reloads the frame.
    const refreshedSrc =
      screen
        .getByRole('img', { name: /current poster frame for/i })
        .getAttribute('src') ?? ''
    expect(refreshedSrc).toMatch(/^https:\/\/cdn\/abc123\.jpg\?v=\d+$/)
    expect(refreshedSrc).not.toBe(fetchedSrc)

    await user.click(screen.getByRole('button', { name: /^next$/i }))
    expect(screen.getByText('Video 2 of 2')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Poster frame text' })).toHaveValue(
      'Video 2'
    )
  })

  it('steps through every frame Sprout holds, starting on the last, and opens the video on Sprout', async () => {
    const user = userEvent.setup()
    renderPage()
    await stageTwoVideos(user)
    await user.click(screen.getByRole('button', { name: /start checking/i }))

    expect(screen.getByText(/^frame 2 of 2$/i)).toBeInTheDocument()
    const current = () => screen.getByRole('img', { name: /current poster frame for/i })
    expect(current().getAttribute('src')).toMatch(/^https:\/\/cdn\/abc123\.jpg\?v=\d+$/)

    await user.click(screen.getByRole('button', { name: /previous poster frame/i }))
    expect(screen.getByText(/^frame 1 of 2$/i)).toBeInTheDocument()
    expect(current().getAttribute('src')).toMatch(
      /^https:\/\/cdn\/abc123-start\.jpg\?v=\d+$/
    )

    // Wraps round rather than stopping at the end.
    await user.click(screen.getByRole('button', { name: /previous poster frame/i }))
    expect(screen.getByText(/^frame 2 of 2$/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /open on sprout/i }))
    expect(openExternalUrl).toHaveBeenCalledWith('https://sproutvideo.com/videos/abc123')
  })

  it('the preset buttons set custom text, and reset returns to the title', async () => {
    const user = userEvent.setup()
    renderPage()
    await stageTwoVideos(user)
    await user.click(screen.getByRole('button', { name: /start checking/i }))
    const text = () => screen.getByRole('textbox', { name: 'Poster frame text' })

    await user.click(screen.getByRole('button', { name: /^introduction$/i }))
    expect(text()).toHaveValue('Introduction')
    expect(screen.getByRole('radio', { name: /custom text/i })).toBeChecked()

    await user.click(screen.getByRole('button', { name: /^module overview$/i }))
    expect(text()).toHaveValue('Module overview')

    await user.click(screen.getByRole('button', { name: /reset to default/i }))
    expect(text()).toHaveValue('Video 1')
    expect(screen.getByRole('radio', { name: /use video title/i })).toBeChecked()

    // Reset dropped the custom text, so custom starts again from the title.
    await user.click(screen.getByRole('radio', { name: /custom text/i }))
    expect(text()).toHaveValue('Video 1')
  })

  it('custom text belongs to one video, and "update without confirming" skips the dialog', async () => {
    const user = userEvent.setup()
    renderPage()
    await stageTwoVideos(user)
    await user.click(screen.getByRole('button', { name: /start checking/i }))

    await user.click(screen.getByRole('radio', { name: /custom text/i }))
    const text = screen.getByRole('textbox', { name: 'Poster frame text' })
    await user.clear(text)
    await user.type(text, 'Intro')
    await user.click(screen.getByRole('radio', { name: /update without confirming/i }))

    await user.click(screen.getByRole('button', { name: /update poster frame/i }))

    await waitFor(() =>
      expect(setSproutPosterFrame).toHaveBeenCalledWith(
        'abc123',
        'sprout-key',
        expect.any(Uint8Array),
        'posterframe-Intro.jpg'
      )
    )
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^next$/i }))
    expect(screen.getByRole('radio', { name: /use video title/i })).toBeChecked()
    expect(screen.getByRole('textbox', { name: 'Poster frame text' })).toHaveValue(
      'Video 2'
    )
  })

  it('a terminal failure holds the row with its error, and the summary offers a retry', async () => {
    const user = userEvent.setup()
    vi.mocked(setSproutPosterFrame).mockRejectedValue({
      status: 404,
      message: 'Not Found'
    })
    renderPage()
    await stageTwoVideos(user)
    await user.click(screen.getByRole('button', { name: /start checking/i }))
    await user.click(screen.getByRole('radio', { name: /update without confirming/i }))

    await user.click(screen.getByRole('button', { name: /update poster frame/i }))

    expect(await screen.findByText(/not found \(http 404\)/i)).toBeInTheDocument()
    expect(setSproutPosterFrame).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Video 1 of 2')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /skip/i }))
    await user.click(screen.getByRole('button', { name: /finish/i }))

    expect(screen.getByText(/0 updated, 1 skipped, 0 failed/i)).toBeInTheDocument()
    expect(screen.getByText('Batch complete')).toBeInTheDocument()
  })
})
