/**
 * Tests for storage utility - API keys persistence
 * DEBT-014: Add Trello board ID configuration
 *
 * TDD Phase: RED (Writing failing tests first)
 */

import { appStore } from '@shared/store'
import { invoke } from '@tauri-apps/api/core'
import * as tauriPath from '@tauri-apps/api/path'
import * as tauriFs from '@tauri-apps/plugin-fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiKeys, loadApiKeys, saveApiKeys } from './storage'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))

// Mock Tauri APIs
vi.mock('@tauri-apps/api/path', () => ({
  appDataDir: vi.fn(),
  // Without this the join throws, the migration falls back, and the assertions
  // below pass against the concatenated path this issue fixes (#167).
  join: vi.fn((...parts: string[]) =>
    Promise.resolve(parts.join('/').replace(/\/{2,}/g, '/'))
  )
}))

vi.mock('@tauri-apps/plugin-fs', () => ({
  exists: vi.fn(),
  readTextFile: vi.fn(),
  writeTextFile: vi.fn(),
  stat: vi.fn().mockResolvedValue({ isFile: true, isDirectory: false, isSymlink: false }),
  rename: vi.fn(),
  remove: vi.fn(),
  mkdir: vi.fn()
}))

// Mock app store
vi.mock('@shared/store/useAppStore', () => ({
  appStore: {
    getState: vi.fn(() => ({
      setSproutVideoApiKey: vi.fn(),
      setTrelloApiKey: vi.fn(),
      setTrelloApiToken: vi.fn(),
      setTrelloBoardId: vi.fn(), // NEW: For DEBT-014
      setDefaultBackgroundFolder: vi.fn(),
      setRebrandBackgroundFolder: vi.fn(),
      setOllamaUrl: vi.fn()
    }))
  }
}))

/** Stands in for the Rust side: absent keeps a credential, empty removes it. */
let keychain: Record<string, string>

function fakeKeychain(cmd: string, args?: unknown): Promise<unknown> {
  if (cmd === 'credentials_read') return Promise.resolve({ ...keychain })
  if (cmd === 'credentials_update') {
    const { changes } = args as { changes: Record<string, string | undefined> }
    for (const [name, value] of Object.entries(changes)) {
      if (value === '') delete keychain[name]
      else if (value !== undefined) keychain[name] = value
    }
    return Promise.resolve({ ...keychain })
  }
  return Promise.reject(new Error(`unexpected command ${cmd}`))
}

describe('storage utility', () => {
  // No trailing separator: the real appDataDir never returns one, and the
  // trailing slash here is what hid #167 from this suite.
  const mockAppDataDir = '/mock/app/data/dir'
  const mockFilePath = `${mockAppDataDir}/api_keys.json`

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(tauriPath.appDataDir).mockResolvedValue(mockAppDataDir)
    vi.mocked(tauriFs.writeTextFile).mockResolvedValue(undefined)
    keychain = {}
    vi.mocked(invoke).mockImplementation(fakeKeychain)
  })

  describe('ApiKeys interface', () => {
    it('should support trelloBoardId field', () => {
      // Test that TypeScript accepts trelloBoardId
      const apiKeys: ApiKeys = {
        sproutVideo: 'test-sprout-key',
        trello: 'test-trello-key',
        trelloToken: 'test-trello-token',
        trelloBoardId: '55a504d70bed2bd21008dc5a', // NEW FIELD
        defaultBackgroundFolder: '/test/folder',
        ollamaUrl: 'http://localhost:11434'
      }

      expect(apiKeys.trelloBoardId).toBe('55a504d70bed2bd21008dc5a')
    })

    it('should allow trelloBoardId to be optional', () => {
      const apiKeys: ApiKeys = {
        trello: 'test-key'
      }

      expect(apiKeys.trelloBoardId).toBeUndefined()
    })
  })

  describe('saveApiKeys', () => {
    it('should save trelloBoardId to file', async () => {
      const apiKeys: ApiKeys = {
        trello: 'test-key',
        trelloToken: 'test-token',
        trelloBoardId: '55a504d70bed2bd21008dc5a'
      }

      await saveApiKeys(apiKeys)

      expect(tauriFs.writeTextFile).toHaveBeenCalledWith(
        mockFilePath,
        expect.stringContaining('"trelloBoardId": "55a504d70bed2bd21008dc5a"')
      )
    })

    it('should update app store with trelloBoardId', async () => {
      const mockSetTrelloBoardId = vi.fn()
      vi.mocked(appStore.getState).mockReturnValue({
        setSproutVideoApiKey: vi.fn(),
        setTrelloApiKey: vi.fn(),
        setTrelloApiToken: vi.fn(),
        setTrelloBoardId: mockSetTrelloBoardId,
        setDefaultBackgroundFolder: vi.fn(),
        setRebrandBackgroundFolder: vi.fn(),
        setOllamaUrl: vi.fn()
      } as unknown as ReturnType<typeof appStore.getState>)

      const apiKeys: ApiKeys = {
        trelloBoardId: 'custom-board-id-123'
      }

      await saveApiKeys(apiKeys)

      expect(mockSetTrelloBoardId).toHaveBeenCalledWith('custom-board-id-123')
    })

    it('should handle undefined trelloBoardId gracefully', async () => {
      const apiKeys: ApiKeys = {
        trello: 'test-key',
        trelloToken: 'test-token'
        // No trelloBoardId
      }

      await expect(saveApiKeys(apiKeys)).resolves.not.toThrow()
    })

    it('should handle null trelloBoardId gracefully', async () => {
      const apiKeys: ApiKeys = {
        trello: 'test-key',
        trelloToken: 'test-token',
        trelloBoardId: undefined
      }

      await expect(saveApiKeys(apiKeys)).resolves.not.toThrow()
    })

    it('saves settings to the file and credentials to the Keychain', async () => {
      const apiKeys: ApiKeys = {
        sproutVideo: 'sprout-key',
        trello: 'trello-key',
        trelloToken: 'trello-token',
        trelloBoardId: 'board-id-123',
        defaultBackgroundFolder: '/backgrounds',
        ollamaUrl: 'http://localhost:11434'
      }

      await saveApiKeys(apiKeys)

      const settings = {
        trelloBoardId: 'board-id-123',
        defaultBackgroundFolder: '/backgrounds',
        ollamaUrl: 'http://localhost:11434'
      }
      expect(tauriFs.writeTextFile).toHaveBeenCalledWith(
        mockFilePath,
        JSON.stringify(settings, null, 2)
      )
      expect(keychain).toEqual({
        sproutVideo: 'sprout-key',
        trello: 'trello-key',
        trelloToken: 'trello-token'
      })
    })
  })

  describe('loadApiKeys', () => {
    it('should load trelloBoardId from file', async () => {
      const savedData: ApiKeys = {
        trello: 'test-key',
        trelloToken: 'test-token',
        trelloBoardId: '55a504d70bed2bd21008dc5a'
      }

      vi.mocked(tauriFs.exists).mockResolvedValue(true)
      vi.mocked(tauriFs.readTextFile).mockResolvedValue(JSON.stringify(savedData))

      const result = await loadApiKeys()

      expect(result.trelloBoardId).toBe('55a504d70bed2bd21008dc5a')
    })

    it('should update app store with loaded trelloBoardId', async () => {
      const mockSetTrelloBoardId = vi.fn()
      vi.mocked(appStore.getState).mockReturnValue({
        setSproutVideoApiKey: vi.fn(),
        setTrelloApiKey: vi.fn(),
        setTrelloApiToken: vi.fn(),
        setTrelloBoardId: mockSetTrelloBoardId,
        setDefaultBackgroundFolder: vi.fn(),
        setRebrandBackgroundFolder: vi.fn(),
        setOllamaUrl: vi.fn()
      } as unknown as ReturnType<typeof appStore.getState>)

      const savedData: ApiKeys = {
        trelloBoardId: 'loaded-board-id-456'
      }

      vi.mocked(tauriFs.exists).mockResolvedValue(true)
      vi.mocked(tauriFs.readTextFile).mockResolvedValue(JSON.stringify(savedData))

      await loadApiKeys()

      expect(mockSetTrelloBoardId).toHaveBeenCalledWith('loaded-board-id-456')
    })

    it('should return empty object when trelloBoardId is not saved', async () => {
      const savedData: ApiKeys = {
        trello: 'test-key',
        trelloToken: 'test-token'
        // No trelloBoardId
      }

      vi.mocked(tauriFs.exists).mockResolvedValue(true)
      vi.mocked(tauriFs.readTextFile).mockResolvedValue(JSON.stringify(savedData))

      const result = await loadApiKeys()

      expect(result.trelloBoardId).toBeUndefined()
    })

    it('should return empty object when file does not exist', async () => {
      vi.mocked(tauriFs.exists).mockResolvedValue(false)

      const result = await loadApiKeys()

      expect(result).toEqual({})
      expect(result.trelloBoardId).toBeUndefined()
    })

    // Issue #166 B8.1: these two previously asserted `return {}`. Swallowing a
    // read failure reported "nothing configured" for a file that was merely
    // unreadable, so every settings section rendered blank and the Posterframe
    // page claimed no folder was set. saveApiKeys was hardened the same way for
    // issue #155 P5-b; this is the read side of that fix.
    it('b8_1_rethrows_when_the_file_exists_but_cannot_be_read', async () => {
      vi.mocked(tauriFs.exists).mockResolvedValue(true)
      vi.mocked(tauriFs.readTextFile).mockRejectedValue(new Error('Read error'))

      await expect(loadApiKeys()).rejects.toThrow('Read error')
    })

    it('b8_1_rethrows_when_the_file_holds_malformed_json', async () => {
      vi.mocked(tauriFs.exists).mockResolvedValue(true)
      vi.mocked(tauriFs.readTextFile).mockResolvedValue('invalid json {')

      await expect(loadApiKeys()).rejects.toThrow()
    })

    it('b8_2_still_resolves_empty_when_the_file_does_not_exist', async () => {
      vi.mocked(tauriFs.exists).mockResolvedValue(false)

      // First run is not a failure: absent is distinct from unreadable.
      await expect(loadApiKeys()).resolves.toEqual({})
    })
  })

  describe('integration scenarios', () => {
    it('should persist trelloBoardId across save and load cycle', async () => {
      const originalData: ApiKeys = {
        trello: 'key',
        trelloToken: 'token',
        trelloBoardId: 'persistent-board-id'
      }

      // Save
      await saveApiKeys(originalData)
      const savedJson = vi.mocked(tauriFs.writeTextFile).mock.calls[0][1] as string

      // Mock load
      vi.mocked(tauriFs.exists).mockResolvedValue(true)
      vi.mocked(tauriFs.readTextFile).mockResolvedValue(savedJson)

      // Load
      const loadedData = await loadApiKeys()

      expect(loadedData.trelloBoardId).toBe('persistent-board-id')
    })

    it('should not lose existing keys when adding trelloBoardId', async () => {
      const existingData: ApiKeys = {
        sproutVideo: 'sprout-key',
        trello: 'trello-key',
        trelloToken: 'trello-token',
        defaultBackgroundFolder: '/backgrounds'
      }

      const updatedData: ApiKeys = {
        ...existingData,
        trelloBoardId: 'new-board-id'
      }

      await saveApiKeys(updatedData)

      const savedJson = vi.mocked(tauriFs.writeTextFile).mock.calls[0][1] as string
      vi.mocked(tauriFs.exists).mockResolvedValue(true)
      vi.mocked(tauriFs.readTextFile).mockResolvedValue(savedJson)

      expect(await loadApiKeys()).toEqual(updatedData)
    })
  })

  describe('credentials in the Keychain', () => {
    /** The file as an earlier version left it, updated by later writes. */
    let file: string

    const legacy = {
      sproutVideo: 'sprout-key',
      trello: 'trello-key',
      trelloToken: 'trello-token',
      ollamaUrl: 'http://localhost:11434'
    }

    beforeEach(() => {
      file = JSON.stringify(legacy)
      vi.mocked(tauriFs.exists).mockResolvedValue(true)
      vi.mocked(tauriFs.readTextFile).mockImplementation(async () => file)
      vi.mocked(tauriFs.writeTextFile).mockImplementation(async (_path, contents) => {
        file = contents as string
      })
    })

    it('moves credentials out of an existing file on the first load', async () => {
      expect(await loadApiKeys()).toEqual(legacy)

      expect(JSON.parse(file)).toEqual({ ollamaUrl: 'http://localhost:11434' })
      expect(await loadApiKeys()).toEqual(legacy)
    })

    it('leaves the file alone when the Keychain refuses, and still loads', async () => {
      vi.mocked(invoke).mockRejectedValue('User canceled the operation.')

      expect(await loadApiKeys()).toEqual(legacy)

      expect(tauriFs.writeTextFile).not.toHaveBeenCalled()
      expect(JSON.parse(file)).toEqual(legacy)
    })

    it('tries the move again on the next load after a failure', async () => {
      vi.mocked(invoke).mockRejectedValueOnce('User canceled the operation.')
      await loadApiKeys()
      await loadApiKeys()

      expect(keychain.trelloToken).toBe('trello-token')
      expect(file).not.toContain('trello-token')
    })

    it('still loads when the file cannot be rewritten after the move', async () => {
      vi.mocked(tauriFs.writeTextFile).mockRejectedValue(new Error('EACCES'))

      expect(await loadApiKeys()).toEqual(legacy)
    })

    it('rejects when nothing is left in the file and the Keychain cannot be read', async () => {
      // Resolving here would show every credential as never entered.
      file = '{}'
      vi.mocked(invoke).mockRejectedValue('Could not read the macOS Keychain')

      await expect(loadApiKeys()).rejects.toMatch(/could not read/i)
    })

    it('never falls back to the file when the Keychain refuses a save', async () => {
      vi.mocked(invoke).mockRejectedValue('Could not write to the macOS Keychain')

      await expect(saveApiKeys({ trello: 'new-key' })).rejects.toMatch(/could not write/i)

      expect(tauriFs.writeTextFile).not.toHaveBeenCalled()
    })

    it('keeps stored credentials when a save does not mention them', async () => {
      keychain = { sproutVideo: 'sprout-key' }

      await saveApiKeys({ ollamaUrl: 'http://localhost:1' })

      expect(keychain).toEqual({ sproutVideo: 'sprout-key' })
    })

    it('does not let a migrating load undo a save made while it runs', async () => {
      const load = loadApiKeys()
      const save = saveApiKeys({ ...legacy, trello: 'new-key' })
      await Promise.all([load, save])

      expect((await loadApiKeys()).trello).toBe('new-key')
    })
  })

  describe('validation', () => {
    it('should accept valid Trello board ID format (24 hex characters)', async () => {
      const validBoardId = '55a504d70bed2bd21008dc5a' // 24 hex chars
      const apiKeys: ApiKeys = {
        trelloBoardId: validBoardId
      }

      await expect(saveApiKeys(apiKeys)).resolves.not.toThrow()
    })

    it('should accept board IDs of different formats', async () => {
      const boardIds = [
        '55a504d70bed2bd21008dc5a', // Standard 24-char hex
        'abcdef1234567890abcdef12', // Another 24-char hex
        'ABCDEF1234567890ABCDEF12', // Uppercase
        'short', // Short ID (for flexibility)
        '123' // Numeric string
      ]

      for (const boardId of boardIds) {
        const apiKeys: ApiKeys = { trelloBoardId: boardId }
        await expect(saveApiKeys(apiKeys)).resolves.not.toThrow()
      }
    })

    it('should accept empty string as board ID', async () => {
      const apiKeys: ApiKeys = {
        trelloBoardId: ''
      }

      await expect(saveApiKeys(apiKeys)).resolves.not.toThrow()
    })
  })
})
