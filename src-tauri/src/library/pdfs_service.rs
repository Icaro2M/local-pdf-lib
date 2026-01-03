use rusqlite::{Connection, Result};
use std::path::Path;

use crate::library::{pdfs, storage};

fn io_to_sql(e: std::io::Error) -> rusqlite::Error {
  rusqlite::Error::ToSqlConversionFailure(Box::new(e))
}

pub fn add_pdf_with_storage(
  conn: &Connection,
  storage_dir: &Path,
  title: Option<&str>,
  author: Option<&str>,
  year: Option<i64>,
  tags: Option<&str>,
  source_pdf_path: &Path,
  source_cover_path: Option<&Path>,
  group_id: Option<i64>,
) -> Result<i64> {
  storage::ensure_storage_dirs(storage_dir).map_err(io_to_sql)?;

  let new_pdf_rel = storage::save_pdf(storage_dir, source_pdf_path).map_err(io_to_sql)?;
  let new_cover_rel: Option<String> = match source_cover_path {
    Some(p) => Some(storage::save_cover(storage_dir, p).map_err(io_to_sql)?),
    None => None,
  };

  let inserted = pdfs::add_pdf(
    conn,
    title,
    author,
    year,
    tags,
    &new_pdf_rel,
    new_cover_rel.as_deref(),
    group_id,
  );

  match inserted {
    Ok(id) => Ok(id),
    Err(e) => {

      let _ = storage::remove_rel_file(storage_dir, &new_pdf_rel);
      if let Some(c) = new_cover_rel {
        let _ = storage::remove_rel_file(storage_dir, &c);
      }
      Err(e)
    }
  }
}


pub fn update_pdf_with_storage(
  conn: &mut Connection,
  storage_dir: &Path,
  id: i64,
  new_title: Option<&str>,
  new_author: Option<&str>,
  new_year: Option<i64>,
  new_tags: Option<&str>,
  new_group_id: Option<i64>,


  new_source_pdf_path: Option<&Path>,


  new_source_cover_path: Option<&Path>,
  remove_cover: bool,
) -> Result<()> {
  storage::ensure_storage_dirs(storage_dir).map_err(io_to_sql)?;

  let (old_pdf_rel, old_cover_rel) = pdfs::get_pdf_paths(conn, id)?;


  let staged_pdf_rel: Option<String> = match new_source_pdf_path {
    Some(p) => Some(storage::save_pdf(storage_dir, p).map_err(io_to_sql)?),
    None => None,
  };

  let staged_cover_rel: Option<String> = match new_source_cover_path {
    Some(p) => Some(storage::save_cover(storage_dir, p).map_err(io_to_sql)?),
    None => None,
  };

  let tx = conn.transaction()?;

  let db_res: Result<()> = (|| {
    pdfs::update_pdf_metadata(
      &tx,
      id,
      new_title,
      new_author,
      new_year,
      new_tags,
      new_group_id,
    )?;

    if let Some(new_pdf_rel) = staged_pdf_rel.as_deref() {
      pdfs::set_pdf_file_path(&tx, id, new_pdf_rel)?;
    }

    if remove_cover {
      pdfs::set_pdf_cover_path(&tx, id, None)?;
    } else if let Some(new_cover_rel) = staged_cover_rel.as_deref() {
      pdfs::set_pdf_cover_path(&tx, id, Some(new_cover_rel))?;
    }

    Ok(())
  })();

  if let Err(e) = db_res {

    let _ = tx.rollback();

    if let Some(p) = staged_pdf_rel {
      let _ = storage::remove_rel_file(storage_dir, &p);
    }
    if let Some(c) = staged_cover_rel {
      let _ = storage::remove_rel_file(storage_dir, &c);
    }
    return Err(e);
  }

  tx.commit()?;


  if staged_pdf_rel.is_some() {
    let _ = storage::remove_rel_file(storage_dir, &old_pdf_rel);
  }

  if remove_cover {
    if let Some(old) = old_cover_rel {
      let _ = storage::remove_rel_file(storage_dir, &old);
    }
  } else if staged_cover_rel.is_some() {
    if let Some(old) = old_cover_rel {
      let _ = storage::remove_rel_file(storage_dir, &old);
    }
  }

  Ok(())
}

pub fn delete_pdf_with_storage(conn: &Connection, storage_dir: &Path, id: i64) -> Result<()> {
  let (pdf_rel, cover_rel) = pdfs::get_pdf_paths(conn, id)?;

  pdfs::delete_pdf(conn, id)?;


  let _ = storage::remove_rel_file(storage_dir, &pdf_rel);
  if let Some(c) = cover_rel {
    let _ = storage::remove_rel_file(storage_dir, &c);
  }

  Ok(())
}
