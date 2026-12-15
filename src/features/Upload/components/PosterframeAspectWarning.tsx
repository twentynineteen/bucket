/**
 * Off-aspect notice for a poster frame preview (issue #189 B4.2). A warning,
 * not a block: the layout scales by height and still renders, but the design
 * assumes 16:9. Owns its visibility so the surfaces stay simple.
 */

import { AlertTriangle } from 'lucide-react'
import type React from 'react'

export const PosterframeAspectWarning: React.FC<{
  offAspect: boolean
  hasPreview: boolean
  className?: string
}> = ({ offAspect, hasPreview, className = 'mb-3' }) => {
  if (!offAspect || !hasPreview) return null
  return (
    <p
      role="alert"
      className={`text-warning flex items-start gap-1.5 text-xs ${className}`}
    >
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>
        This background is not 16:9, so the title text may sit oddly on the final
        thumbnail.
      </span>
    </p>
  )
}
