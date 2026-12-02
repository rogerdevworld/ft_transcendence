use chrono::Utc;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, Condition, DatabaseConnection, EntityTrait, QueryFilter,
    QueryOrder, QuerySelect, Set, sea_query::Expr,
};

use crate::{
    entities::{notification, user},
    error::AppError,
    features::notifications::dto::NotificationResponse,
};

fn to_response(item: notification::Model) -> NotificationResponse {
    NotificationResponse {
        id: item.id,
        kind: item.kind,
        title: item.title,
        body: item.body,
        resource_type: item.resource_type,
        resource_id: item.resource_id,
        read_at: item.read_at.map(|value| value.to_rfc3339()),
        created_at: item.created_at.to_rfc3339(),
    }
}

pub async fn notify_user(
    db: &DatabaseConnection,
    recipient_id: i32,
    kind: &str,
    title: &str,
    body: &str,
    resource_type: Option<&str>,
    resource_id: Option<i32>,
) -> Result<(), sea_orm::DbErr> {
    notification::ActiveModel {
        recipient_id: Set(recipient_id),
        kind: Set(kind.to_string()),
        title: Set(title.to_string()),
        body: Set(body.to_string()),
        resource_type: Set(resource_type.map(str::to_string)),
        resource_id: Set(resource_id),
        ..Default::default()
    }
    .insert(db)
    .await?;
    Ok(())
}

pub async fn notify_admins(
    db: &DatabaseConnection,
    kind: &str,
    title: &str,
    body: &str,
    resource_type: Option<&str>,
    resource_id: Option<i32>,
) -> Result<(), sea_orm::DbErr> {
    let admins = user::Entity::find()
        .filter(
            Condition::any()
                .add(user::Column::Role.eq("ADMIN"))
                .add(user::Column::Role.eq("admin")),
        )
        .all(db)
        .await?;
    for admin in admins {
        notify_user(db, admin.id, kind, title, body, resource_type, resource_id).await?;
    }
    Ok(())
}

pub async fn list(
    db: &DatabaseConnection,
    recipient_id: i32,
) -> Result<Vec<NotificationResponse>, AppError> {
    Ok(notification::Entity::find()
        .filter(notification::Column::RecipientId.eq(recipient_id))
        .order_by_desc(notification::Column::CreatedAt)
        .limit(100)
        .all(db)
        .await?
        .into_iter()
        .map(to_response)
        .collect())
}

pub async fn mark_read(
    db: &DatabaseConnection,
    recipient_id: i32,
    notification_id: i32,
) -> Result<NotificationResponse, AppError> {
    let found = notification::Entity::find_by_id(notification_id)
        .filter(notification::Column::RecipientId.eq(recipient_id))
        .one(db)
        .await?
        .ok_or_else(|| {
            AppError::NotFound(format!("Notificación {} no encontrada", notification_id))
        })?;
    if found.read_at.is_none() {
        let mut active: notification::ActiveModel = found.into();
        active.read_at = Set(Some(Utc::now()));
        return Ok(to_response(active.update(db).await?));
    }
    Ok(to_response(found))
}

pub async fn mark_all_read(db: &DatabaseConnection, recipient_id: i32) -> Result<u64, AppError> {
    let result = notification::Entity::update_many()
        .col_expr(notification::Column::ReadAt, Expr::value(Utc::now()))
        .filter(notification::Column::RecipientId.eq(recipient_id))
        .filter(notification::Column::ReadAt.is_null())
        .exec(db)
        .await?;
    Ok(result.rows_affected)
}
