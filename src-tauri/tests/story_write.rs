// Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio)
// SPDX-License-Identifier: GPL-3.0-only

use rusqlite::Connection;
use wingnite_story_lib::db::{migrations::apply_schema_and_migrations, story_write::write_story};
use wingnite_story_lib::{AppError, SaveStoryPayload};

fn scene() -> SaveStoryPayload {
    SaveStoryPayload {
        id: String::new(),
        project_id: "default_project".into(),
        title: "Утро".into(),
        category: "I".into(),
        content: "Город".into(),
        expected_revision: 0,
        sort_order: None,
        operator: "test".into(),
    }
}

#[test]
fn only_the_current_revision_of_the_original_book_can_change() -> Result<(), AppError> {
    let mut db = Connection::open_in_memory()?;
    apply_schema_and_migrations(&db)?;
    let tx = db.transaction()?;
    tx.execute("INSERT INTO projects VALUES ('other', 'Book', '', 1, 1)", [])?;
    let first = write_story(&tx, scene())?;
    let second = write_story(&tx, scene())?;
    assert_eq!((first.sort_order, second.sort_order), (0, 1));

    let mut edit = SaveStoryPayload {
        id: first.id,
        expected_revision: first.revision,
        content: "Город проснулся 🌲".into(),
        ..scene()
    };
    let saved = write_story(&tx, edit.clone())?;
    assert_eq!(saved.revision, 2);
    edit.content = "Чужая версия".into();
    assert!(matches!(write_story(&tx, edit.clone()), Err(AppError::RevisionConflict)));
    edit.expected_revision = saved.revision;
    edit.project_id = "other".into();
    assert!(matches!(write_story(&tx, edit.clone()), Err(AppError::RevisionConflict)));
    let stored: (String, String, i64) = tx.query_row(
        "SELECT project_id, content, revision FROM stories WHERE id = ?1",
        [&saved.id],
        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
    )?;
    assert_eq!(stored, (saved.project_id, saved.content, 2));
    let count: i64 = tx.query_row(
        "SELECT COUNT(*) FROM stories_fts WHERE stories_fts MATCH 'проснулся'",
        [],
        |row| row.get(0),
    )?;
    assert_eq!(count, 1);
    tx.execute("DELETE FROM stories WHERE id = ?1", [&saved.id])?;
    edit.project_id = "default_project".into();
    assert!(matches!(write_story(&tx, edit), Err(AppError::RevisionConflict)));
    tx.commit()?;
    Ok(())
}
