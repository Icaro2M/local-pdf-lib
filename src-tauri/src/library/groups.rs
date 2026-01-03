use rusqlite::{params, Connection, Result};
use crate::models::Group;

pub fn list_groups(conn: &Connection) -> Result<Vec<Group>> {
  let mut stmt = conn.prepare("SELECT id, name FROM groups ORDER BY name")?;
  let rows = stmt.query_map([], |row| {
    Ok(Group {
      id: row.get(0)?,
      name: row.get(1)?,
    })
  })?;

  let mut out = Vec::new();
  for r in rows {
    out.push(r?);
  }
  Ok(out)
}

pub fn create_group(conn: &Connection, name: &str) -> Result<i64> {
  conn.execute("INSERT INTO groups (name) VALUES (?1)", params![name])?;
  Ok(conn.last_insert_rowid())
}

pub fn delete_group(conn: &Connection, id: i64) -> Result<()> {
  conn.execute("DELETE FROM groups WHERE id = ?1", params![id])?;
  Ok(())
}


pub fn set_group_name(conn: &Connection, id: i64, new_name: &str) -> Result<()> {
  conn.execute(
    "UPDATE groups SET name = ?2 WHERE id = ?1",
    params![id, new_name],
  )?;
  Ok(())
}

