use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct Group {
  pub id: i64,
  pub name: String,
}


#[derive(Debug, Clone, Serialize)]
pub struct Pdf {
  pub id: i64,
  pub title: Option<String>,
  pub author: Option<String>,
  pub year: Option<i64>,
  pub tags: Option<String>,        
  pub file_path: String,
  pub cover_path: Option<String>,
  pub group_id: Option<i64>,
}
