/**
 * Settings Page Component
 *
 * Layout-only parent with header and 5 per-domain section components.
 * Follows BuildProject/Baker UI patterns with ErrorBoundary wrapper.
 */
import { CACHE } from '@shared/constants'
import { useBreadcrumb } from '@shared/hooks'
import { createQueryError, createQueryOptions, queryKeys, shouldRetry } from '@shared/lib'
import { Button } from '@shared/ui/button'
import ErrorBoundary from '@shared/ui/layout/ErrorBoundary'
import { PageHeader } from '@shared/ui/layout/PageHeader'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import React from 'react'
import { useLocation } from 'react-router-dom'
import { loadSettingsApiKeys } from '../api'
import { useSettingsScroll } from '../hooks/useSettingsScroll'
import AIModelsSection from './AIModelsSection'
import AppearanceSection from './AppearanceSection'
import BackgroundsSection from './BackgroundsSection'
import KavanaghSection from './KavanaghSection'
import SproutVideoSection from './SproutVideoSection'
import TrelloSection from './TrelloSection'

const MotionSection = React.lazy(() =>
  import('@features/Motion').then(m => ({ default: m.MotionSection }))
)

/** Section names by URL hash, worded as in the sidebar. */
const SECTION_LABELS: Record<string, string> = {
  '#ai-models': 'AI models',
  '#appearance': 'Appearance',
  '#backgrounds': 'Backgrounds',
  '#sproutvideo': 'Sprout Video',
  '#trello': 'Trello',
  '#kavanagh': 'Kavanagh',
  '#motion': 'Motion'
}

const SettingsPageContent: React.FC = () => {
  useSettingsScroll()

  // The breadcrumb names the section the URL points at, matching the item the
  // sidebar highlights. Without a hash the page opens on its first section.
  const { hash } = useLocation()
  useBreadcrumb([
    { label: 'Settings', href: '/settings/general' },
    { label: SECTION_LABELS[hash] ?? SECTION_LABELS['#ai-models'] }
  ])

  const {
    data: apiKeys = {},
    isError: settingsUnavailable,
    isPending: settingsPending
  } = useQuery({
    ...createQueryOptions(
      queryKeys.settings.apiKeys(),
      async () => {
        try {
          return await loadSettingsApiKeys()
        } catch (error) {
          throw createQueryError(`Failed to load API keys: ${error}`, 'settings')
        }
      },
      'DYNAMIC',
      {
        staleTime: CACHE.STANDARD,
        gcTime: CACHE.GC_MEDIUM,
        retry: (failureCount: number, error: Error) =>
          shouldRetry(error, failureCount, 'settings')
      }
    )
  })

  return (
    <div className="h-full w-full overflow-x-hidden overflow-y-auto">
      <div className="w-full max-w-full pb-4">
        {/* Header */}
        <PageHeader
          title="Settings"
          description="Configure application settings, API integrations, and preferences"
        />

        {/*
          Loading can wait on a macOS Keychain prompt. Until it finishes `apiKeys`
          is empty, and any save would write that over the user's settings, so the
          whole form is disabled rather than each control.
        */}
        <fieldset
          disabled={settingsPending}
          className="max-w-full min-w-0 space-y-8 px-6 py-4"
        >
          {/*
            loadApiKeys rethrows on an unreadable or unparseable file rather than
            resolving {} (issue #166 B8.1), so a read failure is now visible
            instead of masquerading as "nothing configured". Sections still
            render so their state is inspectable, but they cannot save.
          */}
          {settingsUnavailable && (
            <div
              role="alert"
              className="border-destructive/50 bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg border p-4 text-sm"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">Could not read your saved settings.</p>
                <p className="mt-0.5">
                  The values below may be incomplete. Saving is disabled to avoid
                  overwriting credentials that may still be recoverable.
                </p>
              </div>
            </div>
          )}
          <AIModelsSection apiKeys={apiKeys} settingsUnavailable={settingsUnavailable} />
          <AppearanceSection />
          <BackgroundsSection
            apiKeys={apiKeys}
            settingsUnavailable={settingsUnavailable}
          />
          <SproutVideoSection
            apiKeys={apiKeys}
            settingsUnavailable={settingsUnavailable}
          />
          <TrelloSection apiKeys={apiKeys} settingsUnavailable={settingsUnavailable} />
          <KavanaghSection apiKeys={apiKeys} settingsUnavailable={settingsUnavailable} />
          <React.Suspense
            fallback={<div className="bg-muted h-24 animate-pulse rounded-lg" />}
          >
            <MotionSection />
          </React.Suspense>
        </fieldset>
      </div>
    </div>
  )
}

const Settings: React.FC = () => {
  return (
    <ErrorBoundary
      fallback={(error, retry) => (
        <div className="flex min-h-[400px] flex-col items-center justify-center p-8 text-center">
          <div className="max-w-md">
            <AlertTriangle className="text-destructive mx-auto mb-4 h-12 w-12" />
            <h2 className="text-foreground mb-4 text-2xl font-semibold">
              Settings Error
            </h2>
            <div className="text-muted-foreground mb-6">
              <p>
                An error occurred while loading the Settings page. This could be due to:
              </p>
              <ul className="mt-2 space-y-1 text-left">
                <li>- Storage access issues</li>
                <li>- Invalid configuration data</li>
                <li>- Network connectivity problems</li>
              </ul>
              {error && process.env.NODE_ENV === 'development' && (
                <details className="bg-muted/50 border-border mt-4 rounded-md border p-4 text-left text-sm">
                  <summary className="text-foreground cursor-pointer font-medium">
                    Technical Details
                  </summary>
                  <div className="mt-2">
                    <p>
                      <strong>Error:</strong> {error.message}
                    </p>
                  </div>
                </details>
              )}
            </div>
            <div className="flex justify-center gap-2">
              <Button onClick={retry} className="flex-1">
                <RefreshCw className="mr-2 h-4 w-4" />
                Retry
              </Button>
              <Button
                onClick={() => (window.location.href = '/ingest/build')}
                variant="outline"
                className="flex-1"
              >
                Back to Build
              </Button>
            </div>
          </div>
        </div>
      )}
    >
      <SettingsPageContent />
    </ErrorBoundary>
  )
}

export default Settings
