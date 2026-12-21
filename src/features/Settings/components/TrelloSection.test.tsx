/**
 * Trello settings section: the board picker saves as soon as it changes, so it
 * has to be blocked whenever a save would overwrite settings that did not load.
 */
import { queryKeys } from '@shared/lib'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import TrelloSection from './TrelloSection'

vi.mock('../api', () => ({
  openExternalUrl: vi.fn(),
  saveSettingsApiKeys: vi.fn().mockResolvedValue(undefined)
}))

function renderSection(settingsUnavailable: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  // Boards stay cached for longer than settings do, so the picker can be usable
  // while settings are not.
  client.setQueryData(queryKeys.trello.boards(), [
    { id: 'b1', name: 'Videos', prefs: { permissionLevel: 'private' } }
  ])
  render(
    <QueryClientProvider client={client}>
      <TrelloSection apiKeys={{}} settingsUnavailable={settingsUnavailable} />
    </QueryClientProvider>
  )
}

describe('Trello board picker', () => {
  it('is blocked when settings could not be read', () => {
    renderSection(true)
    expect(screen.getByRole('combobox', { name: 'Trello Board' })).toBeDisabled()
  })

  it('is usable once settings have loaded', () => {
    renderSection(false)
    expect(screen.getByRole('combobox', { name: 'Trello Board' })).toBeEnabled()
  })
})
