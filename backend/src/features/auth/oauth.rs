use sea_orm::{ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, Set};

use crate::{
    entities::user::{self, Entity as User},
    error::AppError,
};

fn ensure_oauth_email_link_allowed(role: &str) -> Result<(), AppError> {
    if role.trim().eq_ignore_ascii_case("admin") {
        return Err(AppError::Forbidden(
            "No se puede asociar OAuth automáticamente a una cuenta administradora".to_string(),
        ));
    }

    Ok(())
}

pub enum OAuthProvider {
    Google {
        sub: String,
        email: Option<String>,
        display_name: Option<String>,
    },
    Intra42 {
        id: i32,
        email: Option<String>,
        login: Option<String>,
    },
}

pub async fn find_or_link_oauth_user(
    db: &DatabaseConnection,
    provider: OAuthProvider,
) -> Result<user::Model, AppError> {
    match provider {
        OAuthProvider::Google {
            sub,
            email,
            display_name,
        } => {
            if let Some(existing) = User::find()
                .filter(user::Column::GoogleId.eq(&sub))
                .one(db)
                .await?
            {
                return Ok(existing);
            }

            let normalized_email = email
                .map(|e| e.trim().to_lowercase())
                .filter(|e| !e.is_empty());

            if let Some(ref mail) = normalized_email {
                if let Some(existing_by_email) = User::find()
                    .filter(user::Column::Email.eq(mail))
                    .one(db)
                    .await?
                {
                    ensure_oauth_email_link_allowed(&existing_by_email.role)?;
                    let mut active: user::ActiveModel = existing_by_email.into();
                    active.google_id = Set(Some(sub));
                    return Ok(active.update(db).await?);
                }
            }

            let final_email =
                normalized_email.unwrap_or_else(|| format!("google_{}@oauth.local", sub));
            let final_name = display_name
                .map(|n| n.trim().to_string())
                .filter(|n| !n.is_empty())
                .unwrap_or_else(|| format!("user_{}", &sub[..sub.len().min(8)]));

            let new_user = user::ActiveModel {
                email: Set(final_email),
                password_hash: Set(None),
                display_name: Set(final_name),
                role: Set("listener".to_string()),
                subscription_plan: Set("FREE".to_string()),
                google_id: Set(Some(sub)),
                ..Default::default()
            };

            Ok(new_user.insert(db).await?)
        }
        OAuthProvider::Intra42 { id, email, login } => {
            if let Some(existing) = User::find()
                .filter(user::Column::IntraId.eq(id))
                .one(db)
                .await?
            {
                return Ok(existing);
            }

            let normalized_email = email
                .map(|e| e.trim().to_lowercase())
                .filter(|e| !e.is_empty());

            if let Some(ref mail) = normalized_email {
                if let Some(existing_by_email) = User::find()
                    .filter(user::Column::Email.eq(mail))
                    .one(db)
                    .await?
                {
                    ensure_oauth_email_link_allowed(&existing_by_email.role)?;
                    let mut active: user::ActiveModel = existing_by_email.into();
                    active.intra_id = Set(Some(id));
                    return Ok(active.update(db).await?);
                }
            }

            let final_email = normalized_email.unwrap_or_else(|| format!("42_{}@oauth.local", id));
            let final_name = login
                .map(|l| l.trim().to_string())
                .filter(|l| !l.is_empty())
                .unwrap_or_else(|| format!("cadet_{}", id));

            let new_user = user::ActiveModel {
                email: Set(final_email),
                password_hash: Set(None),
                display_name: Set(final_name),
                role: Set("listener".to_string()),
                subscription_plan: Set("FREE".to_string()),
                intra_id: Set(Some(id)),
                ..Default::default()
            };

            Ok(new_user.insert(db).await?)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::ensure_oauth_email_link_allowed;

    #[test]
    fn oauth_cannot_auto_link_to_admin_email() {
        assert!(ensure_oauth_email_link_allowed("ADMIN").is_err());
        assert!(ensure_oauth_email_link_allowed("admin").is_err());
    }

    #[test]
    fn oauth_can_auto_link_non_admin_email() {
        assert!(ensure_oauth_email_link_allowed("listener").is_ok());
    }
}
