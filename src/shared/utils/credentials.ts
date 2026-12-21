/**
 * The three secrets Bucket holds, kept in the macOS Keychain by the Rust side
 * (`src-tauri/src/credentials.rs`). Everything else in settings is not secret
 * and stays in api_keys.json.
 */
import { invoke } from '@tauri-apps/api/core'

export interface Credentials {
  sproutVideo?: string
  trello?: string
  trelloToken?: string
}

const CREDENTIAL_FIELDS = ['sproutVideo', 'trello', 'trelloToken'] as const

/** Separates secrets from settings, so only settings can reach the file. */
export function splitCredentials<T extends Credentials>(
  apiKeys: T
): { credentials: Credentials; settings: Omit<T, keyof Credentials> } {
  const { sproutVideo, trello, trelloToken, ...settings } = apiKeys
  return { credentials: { sproutVideo, trello, trelloToken }, settings }
}

/** Whether any secret is actually set, ignoring empty strings. */
export function hasCredentials(credentials: Credentials): boolean {
  return CREDENTIAL_FIELDS.some(field => Boolean(credentials[field]))
}

export async function readCredentials(): Promise<Credentials> {
  return invoke<Credentials>('credentials_read')
}

/**
 * Applies changes and returns what is now stored. An absent field keeps the
 * stored secret; an empty string removes it.
 */
export async function updateCredentials(changes: Credentials): Promise<Credentials> {
  return invoke<Credentials>('credentials_update', { changes })
}
