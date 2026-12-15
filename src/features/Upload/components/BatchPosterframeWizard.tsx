/**
 * BatchPosterframeWizard - one row of the batch, checked by eye.
 *
 * The current poster frame on Sprout sits beside the live canvas so the
 * comparison itself is the check. Presentational apart from the editor hook:
 * every value comes from useBatchPosterframeEditor and the store. The canvas
 * ref is kept out of the editor object handed to the sub-components, because
 * a member expression used as `ref=` reads as a render-time ref access.
 */

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@shared/ui/alert-dialog'
import { Button } from '@shared/ui/button'
import { Input } from '@shared/ui/input'
import { Label } from '@shared/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@shared/ui/select'
import { logger } from '@shared/utils'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  ExternalLink,
  Loader2,
  RefreshCw,
  SkipForward,
  XCircle
} from 'lucide-react'
import { useState, type RefObject } from 'react'
import { openExternalUrl } from '../api'
import { useBatchPosterframeEditor } from '../hooks/useBatchPosterframeEditor'
import { useBatchPosterframeStore } from '../hooks/useBatchPosterframeStore'
import {
  POSTER_FRAME_TEXT_PRESETS,
  posterFrameDisplayUrl,
  shownPosterFrameUrl,
  type BatchItem
} from '../internal/batchPosterframe'
import {
  POSTERFRAME_TEMPLATE_IDS,
  POSTERFRAME_TEMPLATES
} from '../internal/posterframeTemplates'
import { PosterframeAspectWarning } from './PosterframeAspectWarning'

type BatchEditor = Omit<ReturnType<typeof useBatchPosterframeEditor>, 'canvasRef'>

export interface BatchPosterframeWizardProps {
  item: BatchItem
  index: number
  total: number
  /** Rows still without a verdict; abandoning with any left asks first. */
  pending: number
  onNext: () => void
  onBack: () => void
  onSkip: () => void
  onAbandon: () => void
}

function sproutVideoPageUrl(videoId: string): string {
  return `https://sproutvideo.com/videos/${videoId}`
}

function openSproutVideoPage(videoId: string): void {
  openExternalUrl(sproutVideoPageUrl(videoId)).catch((error: unknown) => {
    logger.warn('Could not open the Sprout video page:', error)
  })
}

/** Steps through every frame Sprout holds, for comparison. */
function FrameStepper({ item }: { item: BatchItem }) {
  const stepPosterFrame = useBatchPosterframeStore(state => state.stepPosterFrame)
  const count = item.posterFrameUrls.length

  return (
    <div className="mt-3 flex items-center justify-between gap-2">
      <Button
        variant="outline"
        size="sm"
        aria-label="Previous poster frame"
        onClick={() => stepPosterFrame(item.key, -1)}
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <p className="text-muted-foreground text-xs" aria-live="polite">
        Frame {item.posterFrameIndex + 1} of {count}
      </p>
      <Button
        variant="outline"
        size="sm"
        aria-label="Next poster frame"
        onClick={() => stepPosterFrame(item.key, 1)}
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  )
}

function CurrentFramePane({ item }: { item: BatchItem }) {
  const shownUrl = shownPosterFrameUrl(item)
  const currentUrl = shownUrl
    ? posterFrameDisplayUrl(shownUrl, item.posterFrameVersion)
    : null

  return (
    <section className="bg-card border-border rounded-xl border p-4 shadow-sm">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-foreground text-sm font-semibold">Current on Sprout</h3>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {item.status === 'updated'
              ? 'Refreshed after your update.'
              : 'Opens on the last frame, where an uploaded poster frame lands.'}
          </p>
        </div>
        {item.videoId && (
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 gap-1.5"
            onClick={() => openSproutVideoPage(item.videoId ?? '')}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open on Sprout
          </Button>
        )}
      </div>
      {currentUrl ? (
        <img
          src={currentUrl}
          alt={`Current poster frame for ${item.title ?? item.videoId}`}
          className="border-border aspect-video w-full rounded border object-cover"
        />
      ) : (
        <div className="border-border bg-muted/20 flex aspect-video w-full items-center justify-center rounded border">
          <p className="text-muted-foreground text-sm italic">
            Sprout has no poster frame for this video yet.
          </p>
        </div>
      )}
      {item.posterFrameUrls.length > 1 && <FrameStepper item={item} />}
    </section>
  )
}

function NewFramePane({
  canvasRef,
  previewImageUrl,
  offAspect
}: {
  canvasRef: RefObject<HTMLCanvasElement | null>
  previewImageUrl: string | null
  offAspect: boolean
}) {
  return (
    <section className="bg-card border-border rounded-xl border p-4 shadow-sm">
      <div className="mb-3">
        <h3 className="text-foreground text-sm font-semibold">New poster frame</h3>
        <p className="text-muted-foreground mt-0.5 text-xs">
          What will be sent when you press Update.
        </p>
      </div>
      {previewImageUrl ? (
        <div className="border-border aspect-video w-full overflow-hidden rounded border">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="Poster frame preview"
            className="h-full w-full"
          />
        </div>
      ) : (
        <div className="border-border bg-muted/20 flex aspect-video w-full items-center justify-center rounded border">
          <p className="text-muted-foreground text-sm italic">
            Select a background to preview the poster frame.
          </p>
        </div>
      )}
      <PosterframeAspectWarning
        offAspect={offAspect}
        hasPreview={previewImageUrl !== null}
        className="mt-3"
      />
    </section>
  )
}

function EditorControls({ editor, working }: { editor: BatchEditor; working: boolean }) {
  const selectedName = editor.selectedBackground?.split('/').pop() ?? ''

  return (
    <div className="grid grid-cols-2 gap-4">
      <div className="space-y-2">
        <Label htmlFor="batch-poster-frame-template">Template</Label>
        <Select
          value={editor.template}
          onValueChange={value => editor.setTemplate(value as typeof editor.template)}
          disabled={working}
        >
          <SelectTrigger id="batch-poster-frame-template" className="w-full">
            <SelectValue placeholder="Select a template" />
          </SelectTrigger>
          <SelectContent>
            {POSTERFRAME_TEMPLATE_IDS.map(id => (
              <SelectItem key={id} value={id}>
                {POSTERFRAME_TEMPLATES[id].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="batch-poster-frame-background">Background</Label>
        <Select
          value={editor.selectedBackground ?? ''}
          onValueChange={editor.setSelectedBackground}
          disabled={working || editor.backgrounds.length === 0}
        >
          <SelectTrigger id="batch-poster-frame-background" className="w-full">
            <SelectValue placeholder="Select a background">{selectedName}</SelectValue>
          </SelectTrigger>
          <SelectContent className="max-h-[240px]">
            {editor.backgrounds.map(file => (
              <SelectItem key={file} value={file}>
                {file.split('/').pop()}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <fieldset className="space-y-2" disabled={working}>
        <legend className="text-sm font-medium">Poster frame text</legend>
        <div className="flex gap-4 text-sm">
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="radio"
              name="batch-poster-frame-text-mode"
              value="title"
              checked={editor.textMode === 'title'}
              onChange={() => editor.setTextMode('title')}
            />
            Use video title
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="radio"
              name="batch-poster-frame-text-mode"
              value="custom"
              checked={editor.textMode === 'custom'}
              onChange={() => editor.setTextMode('custom')}
            />
            Custom text
          </label>
        </div>
        <Input
          aria-label="Poster frame text"
          value={editor.text}
          onChange={event => editor.setCustomText(event.target.value)}
          readOnly={editor.textMode === 'title'}
          maxLength={200}
        />
        <div className="flex flex-wrap gap-2">
          {POSTER_FRAME_TEXT_PRESETS.map(preset => (
            <Button
              key={preset}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => editor.usePresetText(preset)}
            >
              {preset}
            </Button>
          ))}
          <Button type="button" variant="ghost" size="sm" onClick={editor.resetText}>
            Reset to default
          </Button>
        </div>
        <p className="text-muted-foreground text-xs">
          {editor.textMode === 'title'
            ? 'The part of the title after the last hyphen.'
            : 'Applies to this video only.'}
        </p>
      </fieldset>

      <fieldset className="space-y-2" disabled={working}>
        <legend className="text-sm font-medium">Before each update</legend>
        <div className="flex flex-col gap-1.5 text-sm">
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="radio"
              name="batch-poster-frame-confirm"
              value="confirm"
              checked={editor.confirmEach}
              onChange={() => editor.setConfirmEach(true)}
            />
            Confirm each update
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="radio"
              name="batch-poster-frame-confirm"
              value="direct"
              checked={!editor.confirmEach}
              onChange={() => editor.setConfirmEach(false)}
            />
            Update without confirming
          </label>
        </div>
      </fieldset>
    </div>
  )
}

function EditorStatus({ editor }: { editor: BatchEditor }) {
  if (editor.status === 'success') {
    return (
      <p className="text-muted-foreground mt-4 flex items-start gap-1.5 text-xs">
        <CheckCircle2 className="text-success mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          Poster frame set on Sprout Video. The current frame has been refreshed.
        </span>
      </p>
    )
  }

  if (editor.status === 'error' && editor.error) {
    return (
      <div role="alert" className="mt-4 space-y-2">
        <p className="text-destructive flex items-start gap-1.5 text-xs">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{editor.error}</span>
        </p>
        <Button
          onClick={() => void editor.retry()}
          variant="outline"
          size="sm"
          className="gap-1.5"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </Button>
      </div>
    )
  }

  // Saying why Update is unavailable is the difference between a greyed-out
  // button and a usable page.
  if (editor.blockedReason) {
    return <p className="text-muted-foreground mt-4 text-xs">{editor.blockedReason}</p>
  }

  return null
}

function WizardFooter({
  editor,
  working,
  isFirst,
  isLast,
  onNext,
  onBack,
  onSkip
}: {
  editor: BatchEditor
  working: boolean
  isFirst: boolean
  isLast: boolean
  onNext: () => void
  onBack: () => void
  onSkip: () => void
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <Button
        variant="outline"
        onClick={onBack}
        disabled={isFirst || working}
        className="gap-1.5"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </Button>
      <div className="flex gap-2">
        <Button variant="outline" onClick={onSkip} disabled={working} className="gap-1.5">
          <SkipForward className="h-4 w-4" />
          Skip
        </Button>
        <Button
          onClick={editor.requestUpdate}
          disabled={editor.blockedReason !== null || working}
          className="gap-1.5"
        >
          {working ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <CloudUpload className="h-4 w-4" />
          )}
          {working ? 'Updating...' : 'Update poster frame'}
        </Button>
        <Button variant="outline" onClick={onNext} disabled={working} className="gap-1.5">
          {isLast ? 'Finish' : 'Next'}
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}

export function BatchPosterframeWizard({
  item,
  index,
  total,
  pending,
  onNext,
  onBack,
  onSkip,
  onAbandon
}: BatchPosterframeWizardProps) {
  const { canvasRef, ...editor } = useBatchPosterframeEditor(item)
  const [abandonOpen, setAbandonOpen] = useState(false)

  const working = editor.working
  const videoName = item.title ?? item.videoId

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-muted-foreground text-xs">
            Video {index + 1} of {total}
          </p>
          <h2 className="text-foreground truncate text-base font-semibold">
            {videoName}
          </h2>
          <p className="text-muted-foreground text-xs">{item.videoId}</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="gap-1.5"
          disabled={working}
          onClick={() => (pending > 0 ? setAbandonOpen(true) : onAbandon())}
        >
          <XCircle className="h-3.5 w-3.5" />
          Abandon batch
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <CurrentFramePane item={item} />
        <NewFramePane
          canvasRef={canvasRef}
          previewImageUrl={editor.previewImageUrl}
          offAspect={editor.offAspect}
        />
      </div>

      <div className="bg-card border-border rounded-xl border p-4 shadow-sm">
        <EditorControls editor={editor} working={working} />
        <EditorStatus editor={editor} />
      </div>

      <WizardFooter
        editor={editor}
        working={working}
        isFirst={index === 0}
        isLast={index >= total - 1}
        onNext={onNext}
        onBack={onBack}
        onSkip={onSkip}
      />

      <AlertDialog open={editor.confirmOpen} onOpenChange={editor.setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace the poster frame on Sprout?</AlertDialogTitle>
            <AlertDialogDescription>
              This replaces the live poster frame on{' '}
              <span className="text-foreground font-medium">{videoName}</span>. Sprout
              keeps no copy of the old one, so it cannot be undone from Bucket.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void editor.confirmUpdate()}>
              Replace poster frame
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={abandonOpen} onOpenChange={setAbandonOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Abandon this batch?</AlertDialogTitle>
            <AlertDialogDescription>
              {pending} {pending === 1 ? 'video has' : 'videos have'} not been checked
              yet. Poster frames already set on Sprout stay as they are.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep going</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setAbandonOpen(false)
                onAbandon()
              }}
            >
              Abandon batch
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
