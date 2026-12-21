use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct LoginPayload {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RefreshPayload {
    pub refresh_token: String,
}

/// The full session as the backend returns it. Shell-internal only: it carries
/// the refresh token, so it deliberately does not implement `Serialize` and can
/// never be returned to the webview — commands return `WebviewAuthStatus`.
#[derive(Debug, Clone, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AuthSession {
    pub access_token: String,
    pub access_token_expires_at: String,
    pub refresh_token: String,
    pub refresh_token_expires_at: String,
    pub token_type: String,
}

/// Shell-internal auth state (holds refresh tokens; not serializable).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AuthStatus {
    pub session: Option<AuthSession>,
    pub pending_logout_revoke: Option<String>,
    pub is_authenticated: bool,
}

/// What the webview may see of a session (F202): the in-memory access token
/// and the expiries, never the refresh token, which stays in the shell and the
/// OS keychain.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WebviewSession {
    pub access_token: String,
    pub access_token_expires_at: String,
    pub refresh_token_expires_at: String,
    pub token_type: String,
}

/// The auth status returned by every Tauri auth command. The pending logout
/// revoke is reduced to a flag because its value is a refresh token.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WebviewAuthStatus {
    pub session: Option<WebviewSession>,
    pub has_pending_logout_revoke: bool,
    pub is_authenticated: bool,
}

impl From<AuthSession> for WebviewSession {
    fn from(session: AuthSession) -> Self {
        Self {
            access_token: session.access_token,
            access_token_expires_at: session.access_token_expires_at,
            refresh_token_expires_at: session.refresh_token_expires_at,
            token_type: session.token_type,
        }
    }
}

impl From<AuthStatus> for WebviewAuthStatus {
    fn from(status: AuthStatus) -> Self {
        Self {
            session: status.session.map(WebviewSession::from),
            has_pending_logout_revoke: status.pending_logout_revoke.is_some(),
            is_authenticated: status.is_authenticated,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum LogoutStatus {
    REVOKED,
    NOT_FOUND,
    EXPIRED,
    ALREADY_USED,
    ALREADY_REVOKED,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LogoutResponse {
    pub status: LogoutStatus,
    pub message: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommonResponse<T> {
    pub success: bool,
    pub code: String,
    pub message: String,
    pub data: Option<T>,
}

#[cfg(test)]
mod tests {
    use super::{AuthSession, AuthStatus, CommonResponse, LogoutResponse, LogoutStatus, WebviewAuthStatus};

    #[test]
    fn auth_session_deserializes_backend_payload_shape() {
        let session: AuthSession = serde_json::from_str(
            r#"{
                "accessToken":"access-token",
                "accessTokenExpiresAt":"2030-01-01T00:15:00Z",
                "refreshToken":"refresh-token",
                "refreshTokenExpiresAt":"2030-01-08T00:00:00Z",
                "tokenType":"Bearer"
            }"#,
        )
        .unwrap();

        assert_eq!(session.access_token, "access-token");
        assert_eq!(session.refresh_token, "refresh-token");
        assert_eq!(session.token_type, "Bearer");
    }

    #[test]
    fn common_response_deserializes_failure_envelope() {
        let response: CommonResponse<LogoutResponse> = serde_json::from_str(
            r#"{
                "success": false,
                "code": "AUTH_LOGOUT_EXPIRED",
                "message": "Refresh token expired",
                "data": {
                    "status": "EXPIRED",
                    "message": "Refresh token expired"
                }
            }"#,
        )
        .unwrap();

        assert!(!response.success);
        assert_eq!(response.code, "AUTH_LOGOUT_EXPIRED");
        assert_eq!(
            response.data,
            Some(LogoutResponse {
                status: LogoutStatus::EXPIRED,
                message: "Refresh token expired".to_string(),
            })
        );
    }

    #[test]
    fn webview_auth_status_never_serializes_the_refresh_token() {
        let status = WebviewAuthStatus::from(AuthStatus {
            session: Some(sample_session()),
            pending_logout_revoke: None,
            is_authenticated: true,
        });

        let json = serde_json::to_value(&status).unwrap();

        assert_eq!(
            json,
            serde_json::json!({
                "session": {
                    "accessToken": "access-token",
                    "accessTokenExpiresAt": "2030-01-01T00:15:00Z",
                    "refreshTokenExpiresAt": "2030-01-08T00:00:00Z",
                    "tokenType": "Bearer"
                },
                "hasPendingLogoutRevoke": false,
                "isAuthenticated": true
            })
        );
        assert!(!json.to_string().contains("refresh-token"));
    }

    #[test]
    fn webview_auth_status_reduces_pending_logout_revoke_to_a_flag() {
        let status = WebviewAuthStatus::from(AuthStatus {
            session: None,
            pending_logout_revoke: Some("refresh-token".to_string()),
            is_authenticated: false,
        });

        let json = serde_json::to_value(&status).unwrap();

        assert_eq!(
            json,
            serde_json::json!({
                "session": null,
                "hasPendingLogoutRevoke": true,
                "isAuthenticated": false
            })
        );
    }

    fn sample_session() -> AuthSession {
        AuthSession {
            access_token: "access-token".to_string(),
            access_token_expires_at: "2030-01-01T00:15:00Z".to_string(),
            refresh_token: "refresh-token".to_string(),
            refresh_token_expires_at: "2030-01-08T00:00:00Z".to_string(),
            token_type: "Bearer".to_string(),
        }
    }
}
