pub mod state;
pub mod db;
pub mod models;
pub mod library;
pub mod commands;
pub mod settings;

use std::fs;
use tauri::Manager;

use crate::commands::groups::{list_groups, create_group, delete_group, set_group_name};
use crate::commands::pdfs::{add_pdf, update_pdf, delete_pdf, list_pdfs};
use crate::commands::settings::{get_storage_dir, set_storage_dir};
use crate::db::init_db;
use crate::settings::{load_settings, save_settings};

use crate::state::AppState;

#[tauri::command]
fn greet(name: &str) -> String {
  format!("Hello, {}! You've been greeted from Rust!", name)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .setup(|app| {
      let app_data = app.path().app_data_dir().map_err(|e| e.to_string())?;


      let mut settings = load_settings(&app_data).map_err(|e| e.to_string())?;


      let storage_dir = match settings.storage_dir.clone() {
        Some(p) => p,
        None => {
          let p = app
            .path()
            .document_dir()
            .map(|d| d.join("LocalPdfLib"))
            .unwrap_or_else(|_| app_data.join("storage"));

          settings.storage_dir = Some(p.clone());
          save_settings(&app_data, &settings).map_err(|e| e.to_string())?;
          p
        }
      };


      fs::create_dir_all(&storage_dir).map_err(|e| e.to_string())?;
      crate::library::storage::ensure_storage_dirs(&storage_dir).map_err(|e| e.to_string())?;


      let db_path = app_data.join("library.db");

      init_db(&db_path).map_err(|e| e.to_string())?;

      app.manage(AppState::new(db_path, storage_dir));
      Ok(())
    })
    .plugin(tauri_plugin_opener::init())
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_fs::init())
    .invoke_handler(tauri::generate_handler![
    greet,

    list_groups,
    create_group,
    delete_group,
    set_group_name,

    add_pdf,
    update_pdf,
    delete_pdf,
    list_pdfs,

    get_storage_dir,
    set_storage_dir
  ])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
