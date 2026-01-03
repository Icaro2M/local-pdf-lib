use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use uuid::Uuid;

fn ensure_dir(p: &Path) -> io::Result<()> {
  fs::create_dir_all(p)
}

pub fn ensure_storage_dirs(storage_dir: &Path) -> io::Result<()> {
  ensure_dir(&storage_dir.join("pdfs"))?;
  ensure_dir(&storage_dir.join("covers"))?;
  Ok(())
}

fn ext_of(path: &Path) -> Option<String> {
  path
    .extension()
    .and_then(|e| e.to_str())
    .map(|s| s.to_lowercase())
}

fn save_into(storage_dir: &Path, subdir: &str, source_path: &Path) -> io::Result<String> {
  ensure_storage_dirs(storage_dir)?;
  ensure_dir(&storage_dir.join(subdir))?;

  let id = Uuid::new_v4().to_string();
  let ext = ext_of(source_path).unwrap_or_else(|| "bin".to_string());
  let filename = format!("{id}.{ext}");

  let rel = format!("{subdir}/{filename}");
  let abs = storage_dir.join(&rel);

  fs::copy(source_path, &abs)?;
  Ok(rel)
}

pub fn save_pdf(storage_dir: &Path, source_pdf_path: &Path) -> io::Result<String> {
  save_into(storage_dir, "pdfs", source_pdf_path)
}

pub fn save_cover(storage_dir: &Path, source_cover_path: &Path) -> io::Result<String> {
  save_into(storage_dir, "covers", source_cover_path)
}

pub fn remove_rel_file(storage_dir: &Path, rel_path: &str) -> io::Result<()> {
  if rel_path.trim().is_empty() {
    return Ok(());
  }

  let abs: PathBuf = storage_dir.join(rel_path);

  match fs::remove_file(abs) {
    Ok(()) => Ok(()),
    Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
    Err(e) => Err(e),
  }
}

pub fn move_storage_dir(old_dir: &Path, new_dir: &Path) -> io::Result<()> {
  if old_dir == new_dir {
    ensure_storage_dirs(new_dir)?;
    return Ok(());
  }

  fs::create_dir_all(new_dir)?;
  ensure_storage_dirs(new_dir)?;

  if !old_dir.exists() {
    return Ok(());
  }

  move_subdir(old_dir, new_dir, "pdfs")?;
  move_subdir(old_dir, new_dir, "covers")?;

  Ok(())
}

fn move_subdir(old_dir: &Path, new_dir: &Path, sub: &str) -> io::Result<()> {
  let src = old_dir.join(sub);
  if !src.exists() {
    return Ok(());
  }

  let dst = new_dir.join(sub);
  fs::create_dir_all(&dst)?;

  for entry in fs::read_dir(&src)? {
    let entry = entry?;
    let from = entry.path();
    let to = dst.join(entry.file_name());

    match fs::rename(&from, &to) {
      Ok(()) => {}
      Err(_) => {
        if to.exists() {
          return Err(io::Error::new(
            io::ErrorKind::AlreadyExists,
            format!("Arquivo já existe no destino: {}", to.display()),
          ));
        }

        let ty = entry.file_type()?;
        if ty.is_dir() {
          copy_dir_all(&from, &to)?;
          fs::remove_dir_all(&from)?;
        } else {
          fs::copy(&from, &to)?;
          fs::remove_file(&from)?;
        }
      }
    }
  }

  fs::remove_dir_all(&src)?;
  Ok(())
}

fn copy_dir_all(src: &Path, dst: &Path) -> io::Result<()> {
  fs::create_dir_all(dst)?;
  for entry in fs::read_dir(src)? {
    let entry = entry?;
    let ty = entry.file_type()?;
    let from = entry.path();
    let to = dst.join(entry.file_name());

    if ty.is_dir() {
      copy_dir_all(&from, &to)?;
    } else {
      fs::copy(&from, &to)?;
    }
  }
  Ok(())
}
