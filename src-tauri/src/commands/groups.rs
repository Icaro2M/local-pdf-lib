use tauri::State;
use crate::{db, models::Group, state::AppState};

#[tauri::command]
pub fn list_groups(state: State<AppState>) -> Result<Vec<Group>, String> {
  let conn = db::open(&state.db_path).map_err(|e| e.to_string())?;
  crate::library::groups::list_groups(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_group(state: State<AppState>, name: String) -> Result<i64, String> {
  let conn = db::open(&state.db_path).map_err(|e| e.to_string())?;
  crate::library::groups::create_group(&conn, &name).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_group(state: State<AppState>, id: i64) -> Result<(), String> {
  let conn = db::open(&state.db_path).map_err(|e| e.to_string())?;
  crate::library::groups::delete_group(&conn, id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_group_name(state: State<AppState>, id: i64, new_name: String) -> Result<(), String> {
  let conn = db::open(&state.db_path).map_err(|e| e.to_string())?;
  crate::library::groups::set_group_name(&conn, id, &new_name).map_err(|e| e.to_string())
}

