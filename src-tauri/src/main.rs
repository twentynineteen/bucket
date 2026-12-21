#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// Module declarations
mod baker;
mod build_project;
mod commands;
mod kavanagh;
mod motion;
mod utils;

// Imports
use app_lib::http_client::SproutHttp;
use log::info;
use simple_logger::SimpleLogger;

// Re-exports from modules
use baker::*;
use build_project::{transfer_files_with_progress, cancel_file_transfer, OperationRegistry};
use commands::*;
use kavanagh::{
    kavanagh_cancel_run, kavanagh_detect_ffmpeg, kavanagh_run_check, kavanagh_save_evidence,
    KavanaghRunState,
};
use motion::{
    motion_render_cancel, motion_render_finish, motion_render_frame, motion_render_start,
    MotionRenderState,
};

fn main() {
    SimpleLogger::new().init().unwrap();

    info!("Tauri App Started");

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            #[cfg(desktop)]
            app.handle()
                .plugin(tauri_plugin_updater::Builder::new().build())?;

            Ok(())
        })
        .manage(baker::ScanState::new())
        .manage(SproutHttp::new().expect("Failed to build the Sprout HTTP client"))
        .manage(OperationRegistry::new())
        .manage(KavanaghRunState::new())
        .manage(MotionRenderState::new())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_macos_permissions::init())
        .invoke_handler(tauri::generate_handler![
            get_folders,
            upload_video,
            // Issue #282: replace the source file of an existing Sprout video
            replace_video,
            // Issue #225: a running Sprout upload can be addressed and stopped
            cancel_upload,
            copy_premiere_project,
            show_confirmation_dialog,
            open_resource_file,
            get_username,
            open_folder,
            // Issue #168: batched existence probe for stored breadcrumbs paths
            paths_exist,
            // Issue #303: the one owner of breadcrumbs.json
            breadcrumbs_read,
            breadcrumbs_apply,
            breadcrumbs_preview,
            // Third-party credentials, in the macOS Keychain
            credentials_read,
            credentials_update,
            baker_start_scan,
            baker_get_scan_status,
            baker_cancel_scan,
            baker_validate_folder,
            baker_read_breadcrumbs,
            baker_update_breadcrumbs,
            baker_update_breadcrumbs_sizes,
            baker_repair_breadcrumbs,
            baker_scan_current_files,
            get_folder_size,
            baker_read_raw_breadcrumbs,
            // Feature 004: Multiple video links and Trello cards
            baker_get_video_links,
            baker_associate_video_link,
            baker_remove_video_link,
            baker_update_video_link,
            baker_reorder_video_links,
            baker_get_trello_cards,
            baker_associate_trello_card,
            baker_remove_trello_card,
            baker_fetch_trello_card_details,
            fetch_trello_boards,
            // Feature 004 Phase 2: Sprout Video URL auto-fetch
            fetch_sprout_video_details,
            // Sprout title + Trello rename: local duration fallback probe
            get_video_duration,
            // Issue #140: branded poster frames during a Baker upload
            set_sprout_poster_frame,
            save_poster_frame_copy,
            // Feature 006: AI-Powered Autocue Script Formatter
            parse_docx_file,
            generate_docx_file,
            validate_docx_file,
            validate_provider_connection,
            validate_provider_with_auth,
            // Feature 006 RAG: Vector search for script examples
            search_similar_scripts,
            get_example_by_id,
            get_all_examples,
            // Feature 007: Example embedding management
            get_all_examples_with_metadata,
            upload_example,
            replace_example,
            delete_example,
            // Premiere Pro Plugin Management
            get_available_plugins,
            install_plugin,
            check_plugin_installed,
            get_cep_directory,
            enable_cep_debug_mode,
            open_cep_folder,
            // BuildProject: File transfer with progress and cancellation
            transfer_files_with_progress,
            cancel_file_transfer,
            // Issue #180: Video QC - ffmpeg discovery and the watermark check
            kavanagh_detect_ffmpeg,
            kavanagh_run_check,
            kavanagh_cancel_run,
            kavanagh_save_evidence,
            // Issue #326: Motion Marketplace video render pipeline
            motion_render_start,
            motion_render_frame,
            motion_render_finish,
            motion_render_cancel
        ])
        .run(tauri::generate_context!())
        .expect("error while running Tauri application");
}
