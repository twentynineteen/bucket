import { appStore } from '@shared/store'
import { exists, readTextFile, writeTextFile } from '@tauri-apps/plugin-fs'
import { removeMisplacedResidue, resolveAppDataFile } from './appDataPath'
import {
  hasCredentials,
  readCredentials,
  splitCredentials,
  updateCredentials,
  type Credentials
} from './credentials'
import { logger } from './logger'

const setSproutVideoApiKey = (state: string) =>
  appStore.getState().setSproutVideoApiKey(state)
const setTrelloApiKey = (state: string) => appStore.getState().setTrelloApiKey(state)
const setTrelloApiToken = (state: string) => appStore.getState().setTrelloApiToken(state)
const setTrelloBoardId = (state: string) => appStore.getState().setTrelloBoardId(state)
const setOllamaUrl = (state: string) => appStore.getState().setOllamaUrl(state)

// Settings and credentials together, as the app sees them. On disk they part:
// see saveApiKeys.
export interface ApiKeys {
  sproutVideo?: string
  trello?: string
  trelloToken?: string
  trelloBoardId?: string // DEBT-014: Configurable Trello board ID
  // Add more services as needed.
  defaultBackgroundFolder?: string
  /** Backgrounds for the Rebrand posterframe template (issue #189). The
   * pre-existing defaultBackgroundFolder key serves the Classic template. */
  rebrandBackgroundFolder?: string
  /** Default Sprout upload folder id (issue #155). Undefined means root. */
  sproutDefaultFolderId?: string
  /** Human-readable label for the default folder, so the UI can render it
   *  before the folder tree loads. */
  sproutDefaultFolderName?: string
  ollamaUrl?: string
  /** Folder holding the QC reference pools, with `watermarks/` and `stings/`
   *  subfolders (issue #180). Undefined means QC has nothing to compare against. */
  kavanaghReferenceFolder?: string
  /** Directory holding ffmpeg and ffprobe, when they are not in a standard
   *  location (issue #180). Undefined searches /opt/homebrew/bin, /usr/local/bin
   *  and /usr/bin. */
  ffmpegDirectory?: string
  /** Advanced override for the QC watermark match confidence (issue #180, D18).
   *  Undefined uses the calibrated default in `@shared/constants`; a run under an
   *  override says so in its report. */
  kavanaghMatchThreshold?: number
}

/** Settings only. The name predates credentials moving to the Keychain. */
const API_KEYS_FILE = 'api_keys.json'

/** Superseded by api_keys.json and read by nothing; swept up on the way past
 *  (issue #167). */
const LEGACY_API_KEY_FILE = 'api_key.txt'

// Background folder state. Normalised to null: a settings file written
// before a key existed hydrates `undefined`, which any `!== null` check
// reads as "configured" (issue #189, review round finding 1).
const setDefaultBackgroundFolder = (path: string | undefined) =>
  appStore.getState().setDefaultBackgroundFolder(path ?? null)
const setRebrandBackgroundFolder = (path: string | undefined) =>
  appStore.getState().setRebrandBackgroundFolder(path ?? null)

// Get full path for storing API keys.
//
// Joined rather than concatenated, and any copy an earlier build left beside
// the app data directory is relocated first (issue #167).
const getFilePath = async () => {
  const path = await resolveAppDataFile(API_KEYS_FILE)
  await removeMisplacedResidue(LEGACY_API_KEY_FILE)
  return path
}

const writeSettings = (path: string, settings: object) =>
  writeTextFile(path, JSON.stringify(settings, null, 2))

// The store declares these three as `string` and starts them at ''. An ApiKeys
// with the key absent used to put `undefined` in a slot the store's own type
// promises is a string (#210).
const hydrateCredentials = (credentials: Credentials) => {
  setSproutVideoApiKey(credentials.sproutVideo ?? '')
  setTrelloApiKey(credentials.trello ?? '')
  setTrelloApiToken(credentials.trelloToken ?? '')
}

const hydrateSettings = (settings: ApiKeys) => {
  if (settings.trelloBoardId !== undefined) setTrelloBoardId(settings.trelloBoardId)
  setDefaultBackgroundFolder(settings.defaultBackgroundFolder)
  setRebrandBackgroundFolder(settings.rebrandBackgroundFolder)
  if (settings.ollamaUrl) setOllamaUrl(settings.ollamaUrl)
}

/**
 * Runs loads and saves one at a time. A load can write, when it migrates
 * credentials, so one overlapping a save could put the old values back.
 */
let lastOperation: Promise<unknown> = Promise.resolve()
const inTurn = <T>(operation: () => Promise<T>): Promise<T> => {
  const result = lastOperation.then(operation, operation)
  lastOperation = result
  return result
}

/**
 * Saves credentials to the Keychain and settings to api_keys.json.
 *
 * Credentials go first: if the Keychain refuses, nothing is written, and they
 * are never put in the file instead. A credential missing from `apiKeys` is left
 * as it was; an empty string removes it.
 */
export const saveApiKeys = (apiKeys: ApiKeys): Promise<void> =>
  inTurn(async () => {
    try {
      const { credentials, settings } = splitCredentials(apiKeys)
      hydrateSettings(settings)

      const filePath = await getFilePath()
      hydrateCredentials(await updateCredentials(credentials))
      await writeSettings(filePath, settings)
    } catch (error) {
      logger.error('Error saving API keys:', error)
      // Rethrow: swallowing this told callers the write succeeded, so the user
      // saw a saved setting that was gone at next launch (issue #155 P5-b).
      throw error
    }
  })

/**
 * Moves credentials an earlier version left in api_keys.json into the Keychain.
 *
 * The file is stripped only after Rust has read the new values back. If either
 * step fails the file keeps its copy, the app carries on with it, and the next
 * load tries again.
 */
async function migrateCredentials(
  filePath: string,
  fromFile: Credentials,
  settings: object
): Promise<Credentials> {
  try {
    const stored = await updateCredentials(fromFile)
    await writeSettings(filePath, settings)
    return stored
  } catch (error) {
    logger.error('Could not move credentials to the Keychain:', error)
    return fromFile
  }
}

/** Loads settings from api_keys.json and credentials from the Keychain. */
export const loadApiKeys = (): Promise<ApiKeys> =>
  inTurn(async () => {
    try {
      const filePath = await getFilePath()
      const saved: ApiKeys = (await exists(filePath))
        ? JSON.parse(await readTextFile(filePath))
        : {}

      const { credentials: fromFile, settings } = splitCredentials(saved)
      const credentials = hasCredentials(fromFile)
        ? await migrateCredentials(filePath, fromFile, settings)
        : await readCredentials()

      hydrateCredentials(credentials)
      hydrateSettings(settings)

      return { ...settings, ...credentials }
    } catch (error) {
      logger.error('Error loading API keys:', error)
      // Rethrow, mirroring saveApiKeys above. Returning {} turned a failure into a
      // success: every settings section rendered as never-configured and the
      // Posterframe page claimed no background folder was set, while the file on
      // disk was merely unreadable rather than lost (issue #166 B8.1). A genuinely
      // absent file still counts as empty settings, because a first run is not a
      // failure.
      throw error
    }
  })
