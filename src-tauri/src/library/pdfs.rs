use rusqlite::{params, Connection, Result};
use rusqlite::types::Value;
use crate::models::Pdf;


pub fn add_pdf(
  conn: &Connection,
  title: Option<&str>,
  author: Option<&str>,
  year: Option<i64>,
  tags: Option<&str>,
  file_rel_path: &str,
  cover_rel_path: Option<&str>,
  group_id: Option<i64>,
) -> Result<i64> {
  conn.execute(
    r#"
    INSERT INTO pdfs (title, author, year, tags, file_path, cover_path, group_id)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
    "#,
    params![title, author, year, tags, file_rel_path, cover_rel_path, group_id],
  )?;
  Ok(conn.last_insert_rowid())
}

pub fn delete_pdf(conn: &Connection, id: i64) -> Result<()> {
  conn.execute("DELETE FROM pdfs WHERE id = ?1", params![id])?;
  Ok(())
}

pub fn get_pdf_paths(conn: &Connection, id: i64) -> Result<(String, Option<String>)> {
  conn.query_row(
    "SELECT file_path, cover_path FROM pdfs WHERE id = ?1",
    params![id],
    |row| Ok((row.get(0)?, row.get(1)?)),
  )
}

pub fn update_pdf_metadata(
  conn: &Connection,
  id: i64,
  new_title: Option<&str>,
  new_author: Option<&str>,
  new_year: Option<i64>,
  new_tags: Option<&str>,
  new_group_id: Option<i64>,
) -> Result<()> {
  conn.execute(
    r#"
    UPDATE pdfs
    SET
      title = CASE
        WHEN ?1 IS NULL THEN title
        WHEN ?1 = '' THEN NULL
        ELSE ?1
      END,
      author = CASE
        WHEN ?2 IS NULL THEN author
        WHEN ?2 = '' THEN NULL
        ELSE ?2
      END,
      year = CASE
        WHEN ?3 IS NULL THEN year
        WHEN ?3 = -1 THEN NULL
        ELSE ?3
      END,
      tags = CASE
        WHEN ?4 IS NULL THEN tags
        ELSE ?4
      END,
      group_id = CASE
        WHEN ?5 IS NULL THEN group_id
        WHEN ?5 = -1 THEN NULL
        ELSE ?5
      END,
      updated_at = datetime('now')
    WHERE id = ?6
    "#,
    params![new_title, new_author, new_year, new_tags, new_group_id, id],
  )?;
  Ok(())
}

pub fn set_pdf_file_path(conn: &Connection, id: i64, new_file_rel_path: &str) -> Result<()> {
  conn.execute(
    r#"
    UPDATE pdfs SET file_path = ?1, updated_at = datetime('now')
    WHERE id = ?2
    "#,
    params![new_file_rel_path, id],
  )?;
  Ok(())
}

pub fn set_pdf_cover_path(conn: &Connection, id: i64, new_cover_rel_path: Option<&str>) -> Result<()> {
  conn.execute(
    r#"
    UPDATE pdfs SET cover_path = ?1, updated_at = datetime('now')
    WHERE id = ?2
    "#,
    params![new_cover_rel_path, id],
  )?;
  Ok(())
}






pub fn list_pdfs(
  conn: &Connection,
  group_id: Option<i64>,
  query: Option<&str>,
  cursor: Option<i64>,
  limit: i64,
) -> Result<Vec<Pdf>> {
  let limit = limit.clamp(1, 200);

  let mut sql = String::from(
    r#"
    SELECT
      id, title, author, year, tags, file_path, cover_path, group_id
    FROM pdfs
    WHERE 1=1
    "#,
  );

  let mut params: Vec<Value> = Vec::new();

  if let Some(gid) = group_id {
    sql.push_str(" AND group_id = ? ");
    params.push(Value::Integer(gid));
  }

  if let Some(c) = cursor {
    sql.push_str(" AND id < ? ");
    params.push(Value::Integer(c));
  }

  if let Some(q) = query {
    let q = q.trim();
    if !q.is_empty() {
      sql.push_str(
        r#"
        AND (
          lower(coalesce(title,''))  LIKE lower(?)
          OR lower(coalesce(author,'')) LIKE lower(?)
          OR lower(coalesce(tags,''))   LIKE lower(?)
        )
        "#,
      );
      let pat = format!("%{}%", q);
      params.push(Value::Text(pat.clone()));
      params.push(Value::Text(pat.clone()));
      params.push(Value::Text(pat));
    }
  }

  sql.push_str(" ORDER BY id DESC LIMIT ? ");
  params.push(Value::Integer(limit));

  let mut stmt = conn.prepare(&sql)?;
  let rows = stmt.query_map(rusqlite::params_from_iter(params), |row| {
    Ok(Pdf {
      id: row.get(0)?,
      title: row.get(1)?,
      author: row.get(2)?,
      year: row.get(3)?,
      tags: row.get(4)?,
      file_path: row.get(5)?,
      cover_path: row.get(6)?,
      group_id: row.get(7)?,

    })
  })?;

  let mut out = Vec::new();
  for r in rows {
    out.push(r?);
  }
  Ok(out)
}