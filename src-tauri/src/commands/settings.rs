// src/commands/settings.rs

use std::path::PathBuf;
use tauri::{Manager, State};

use crate::{
  settings::{load_settings, save_settings},
  state::AppState,
};

#[tauri::command]
pub fn get_storage_dir(state: State<AppState>) -> Result<String, String> {
  let p = state.storage_dir_clone();
  Ok(p.to_string_lossy().to_string())
}

#[tauri::command]
pub fn set_storage_dir(
  app: tauri::AppHandle,
  state: State<AppState>,
  new_dir: String,
  move_existing: bool,
) -> Result<(), String> {
  let new_dir = PathBuf::from(new_dir);


  let old_dir = state.storage_dir_clone();


  if move_existing {
    crate::library::storage::move_storage_dir(&old_dir, &new_dir).map_err(|e| e.to_string())?;
  } else {
    std::fs::create_dir_all(&new_dir).map_err(|e| e.to_string())?;
  }


  crate::library::storage::ensure_storage_dirs(&new_dir).map_err(|e| e.to_string())?;

  state.set_storage_dir(new_dir.clone());

  let app_data = app.path().app_data_dir().map_err(|e| e.to_string())?;
  let mut settings = load_settings(&app_data).map_err(|e| e.to_string())?;
  settings.storage_dir = Some(new_dir);
  save_settings(&app_data, &settings).map_err(|e| e.to_string())?;

  Ok(())
}
