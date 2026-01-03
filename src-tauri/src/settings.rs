

use serde::{Deserialize, Serialize};
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Settings {

  pub storage_dir: Option<PathBuf>,
}

fn settings_path(app_data_dir: &Path) -> PathBuf {
  app_data_dir.join("settings.json")
}

pub fn load_settings(app_data_dir: &Path) -> io::Result<Settings> {
  let path = settings_path(app_data_dir);

  match fs::read_to_string(&path) {
    Ok(s) => {
      let parsed: Settings =
        serde_json::from_str(&s).map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))?;
      Ok(parsed)
    }
    Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(Settings::default()),
    Err(e) => Err(e),
  }
}

pub fn save_settings(app_data_dir: &Path, settings: &Settings) -> io::Result<()> {
  fs::create_dir_all(app_data_dir)?;
  let path = settings_path(app_data_dir);

  let json =
    serde_json::to_string_pretty(settings).map_err(|e| io::Error::new(io::ErrorKind::Other, e))?;

  let tmp = path.with_extension("json.tmp");
  fs::write(&tmp, json)?;
  fs::rename(&tmp, &path)?;

  Ok(())
}
