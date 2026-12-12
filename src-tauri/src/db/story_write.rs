// Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio)
// SPDX-License-Identifier: GPL-3.0-only

use crate::error::AppError;
use crate::models::{EnterpriseStoryItem, SaveStoryPayload};
use crate::services::crypto_vault::VaultService;
use crate::services::lore_engine::sync_story_embedding;
use rusqlite::{params, Transaction};

pub fn write_story(
    tx: &Transaction<'_>,
    payload: SaveStoryPayload,
) -> Result<EnterpriseStoryItem, AppError> {
    let now = chrono::Utc::now().timestamp();
    let hash = VaultService::calculate_hash(&payload.content);
    let (id, revision, sort_order) = if payload.id.is_empty() {
        let id = uuid::Uuid::new_v4().to_string();
        let order: i64 = tx.query_row(
            "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM stories WHERE project_id = ?1",
            params![payload.project_id],
            |row| row.get(0),
        )?;
        tx.execute(
            "INSERT INTO stories (id, project_id, title, content, category, revision, sort_order, content_hash, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?7, ?8)",
            params![id, payload.project_id, payload.title, payload.content, payload.category, order, hash, now],
        )?;
        (id, 1, order)
    } else {
        let changed = tx.execute(
            "UPDATE stories SET title = ?1, content = ?2, category = ?3,
             revision = revision + 1, content_hash = ?4, updated_at = ?5
             WHERE id = ?6 AND project_id = ?7 AND revision = ?8",
            params![
                payload.title,
                payload.content,
                payload.category,
                hash,
                now,
                payload.id,
                payload.project_id,
                payload.expected_revision
            ],
        )?;
        if changed != 1 {
            return Err(AppError::RevisionConflict);
        }
        let (revision, order): (i64, i64) = tx.query_row(
            "SELECT revision, sort_order FROM stories WHERE id = ?1",
            params![payload.id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )?;
        (payload.id, revision, order)
    };

    sync_story_embedding(tx, &id, &payload.content)?;
    Ok(EnterpriseStoryItem {
        id,
        project_id: payload.project_id,
        title: payload.title,
        content: payload.content,
        category: payload.category,
        revision,
        sort_order,
        content_hash: hash,
        updated_at: now,
    })
}
