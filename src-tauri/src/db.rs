use rusqlite::{Connection, Result};
use std::path::Path;

pub fn open(db_path: &Path) -> Result<Connection> {
  let conn = Connection::open(db_path)?;
  conn.execute_batch("PRAGMA foreign_keys = ON;")?;
  Ok(conn)
}

pub fn init_db(db_path: &Path) -> Result<()> {
  let conn = open(db_path)?;

  conn.execute_batch(
    r#"
    CREATE TABLE IF NOT EXISTS groups (
      id   INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS pdfs (
      id   INTEGER PRIMARY KEY,
      title TEXT,
      author TEXT,
      year INTEGER,
      tags TEXT,
      file_path TEXT NOT NULL,
      cover_path TEXT,
      group_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE SET NULL
    );
    "#,

    
  )?;

  Ok(())
}
