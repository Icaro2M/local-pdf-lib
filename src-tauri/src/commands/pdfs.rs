use std::path::PathBuf;
use tauri::State;

use crate::{db, models::Pdf, state::AppState};

#[tauri::command]
pub fn add_pdf(
  state: State<AppState>,
  title: Option<String>,
  author: Option<String>,
  year: Option<i64>,
  tags: Option<String>,
  source_pdf_path: String,
  source_cover_path: Option<String>,
  group_id: Option<i64>,
) -> Result<i64, String> {
  let conn = db::open(&state.db_path).map_err(|e| e.to_string())?;

  let storage_dir = state.storage_dir_clone();

  let pdf_path = PathBuf::from(source_pdf_path);
  let cover_path = source_cover_path.as_ref().map(PathBuf::from);

  crate::library::pdfs_service::add_pdf_with_storage(
    &conn,
    &storage_dir,
    title.as_deref(),
    author.as_deref(),
    year,
    tags.as_deref(),
    &pdf_path,
    cover_path.as_deref(),
    group_id,
  )
  .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_pdf(
  state: State<AppState>,
  id: i64,
  new_title: Option<String>,
  new_author: Option<String>,
  new_year: Option<i64>,
  new_tags: Option<String>,
  new_group_id: Option<i64>,
  new_source_pdf_path: Option<String>,
  new_source_cover_path: Option<String>,
  remove_cover: bool,
) -> Result<(), String> {
  let mut conn = db::open(&state.db_path).map_err(|e| e.to_string())?;

  let storage_dir = state.storage_dir_clone();

  let pdf_path = new_source_pdf_path.as_ref().map(PathBuf::from);
  let cover_path = new_source_cover_path.as_ref().map(PathBuf::from);

  crate::library::pdfs_service::update_pdf_with_storage(
    &mut conn,
    &storage_dir,
    id,
    new_title.as_deref(),
    new_author.as_deref(),
    new_year,
    new_tags.as_deref(),
    new_group_id,
    pdf_path.as_deref(),
    cover_path.as_deref(),
    remove_cover,
  )
  .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_pdf(state: State<AppState>, id: i64) -> Result<(), String> {
  let conn = db::open(&state.db_path).map_err(|e| e.to_string())?;

  let storage_dir = state.storage_dir_clone();

  crate::library::pdfs_service::delete_pdf_with_storage(&conn, &storage_dir, id)
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_pdfs(
  state: State<AppState>,
  group_id: Option<i64>,
  query: Option<String>,
  cursor: Option<i64>,
  limit: Option<i64>,
) -> Result<Vec<Pdf>, String> {
  let conn = db::open(&state.db_path).map_err(|e| e.to_string())?;
  let limit = limit.unwrap_or(50);

  crate::library::pdfs::list_pdfs(&conn, group_id, query.as_deref(), cursor, limit)
    .map_err(|e| e.to_string())
}
