//! Tauri commands for stored credentials. Glue only: the rules live in
//! `app_lib::credentials`, which is tested without Tauri.

use app_lib::credentials::{self, Credentials};
use tauri::async_runtime::spawn_blocking;

/// Reads every stored credential. Blocks while macOS asks for Keychain access,
/// so it runs off the async runtime.
#[tauri::command]
pub async fn credentials_read() -> Result<Credentials, String> {
    spawn_blocking(credentials::read)
        .await
        .map_err(|e| e.to_string())?
}

/// Changes stored credentials and returns what is now stored. An absent field
/// is left alone; an empty string removes that credential.
#[tauri::command]
pub async fn credentials_update(changes: Credentials) -> Result<Credentials, String> {
    spawn_blocking(move || credentials::update(&changes))
        .await
        .map_err(|e| e.to_string())?
}
