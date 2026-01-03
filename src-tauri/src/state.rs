use std::path::PathBuf;
use std::sync::Mutex;

#[derive(Debug)]
pub struct AppState {
  pub db_path: PathBuf,
  pub storage_dir: Mutex<PathBuf>,
}

impl AppState {
  pub fn new(db_path: PathBuf, storage_dir: PathBuf) -> Self {
    Self {
      db_path,
      storage_dir: Mutex::new(storage_dir),
    }
  }

  pub fn storage_dir_clone(&self) -> PathBuf {
    self.storage_dir.lock().unwrap().clone()
  }

  pub fn set_storage_dir(&self, next: PathBuf) {
    *self.storage_dir.lock().unwrap() = next;
  }
}
