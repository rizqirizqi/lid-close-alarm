use crate::config::{clamp_override_volume_percent, AppConfig, PublicConfig, DAEMON_VERSION};
use crate::state::{DaemonState, StateMachine};
use anyhow::{Context, Result};
use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    response::IntoResponse,
    routing::{get, post},
    Json, Router,
};
use parking_lot::RwLock;
use serde::{Deserialize, Serialize};
use std::fs;
use std::net::SocketAddr;
use std::sync::Arc;
use tokio::sync::mpsc;

#[derive(Clone)]
pub struct AppContext {
    pub config: Arc<RwLock<AppConfig>>,
    pub state: Arc<RwLock<StateMachine>>,
    pub events: mpsc::UnboundedSender<DaemonEvent>,
    /// Monotonic millis deadline; 0 means no external unlock claim.
    pub external_unlock_until_ms: Arc<std::sync::atomic::AtomicU64>,
}

pub const EXTERNAL_UNLOCK_CLAIM_TTL_MS: u64 = 5_000;

pub fn external_unlock_is_claimed(until_ms: &std::sync::atomic::AtomicU64) -> bool {
    let until = until_ms.load(std::sync::atomic::Ordering::SeqCst);
    if until == 0 {
        return false;
    }
    current_millis() < until
}

pub fn refresh_external_unlock_claim(until_ms: &std::sync::atomic::AtomicU64) {
    let deadline = current_millis().saturating_add(EXTERNAL_UNLOCK_CLAIM_TTL_MS);
    until_ms.store(deadline, std::sync::atomic::Ordering::SeqCst);
}

pub fn clear_external_unlock_claim(until_ms: &std::sync::atomic::AtomicU64) {
    until_ms.store(0, std::sync::atomic::Ordering::SeqCst);
}

fn current_millis() -> u64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[derive(Debug)]
pub enum DaemonEvent {
    Arm,
    Disarm,
    StartAlarm,
    StopAlarm { from_password: bool },
    TestAlarm,
    SimulateLidClose,
}

#[derive(Serialize)]
pub struct StatusResponse {
    pub version: &'static str,
    pub state: DaemonState,
    pub lid_closed: bool,
    pub is_docked: bool,
    pub alarming: bool,
    pub password_is_set: bool,
    pub enabled: bool,
}

#[derive(Deserialize)]
pub struct UpdateConfigRequest {
    pub enabled: Option<bool>,
    pub volume: Option<f32>,
    pub sound_path: Option<Option<String>>,
    pub skip_when_docked: Option<bool>,
    pub override_system_volume: Option<bool>,
    pub override_volume_percent: Option<u8>,
}

#[derive(Deserialize)]
pub struct PasswordRequest {
    pub current_password: Option<String>,
    pub new_password: String,
}

#[derive(Deserialize)]
pub struct DisarmPasswordRequest {
    pub password: String,
}

fn authorize(headers: &HeaderMap, config: &AppConfig) -> bool {
    let Some(token) = &config.ipc_token else {
        return false;
    };
    let Some(auth) = headers.get("authorization") else {
        return false;
    };
    let Ok(value) = auth.to_str() else {
        return false;
    };
    let expected = format!("Bearer {token}");
    value == expected
}

async fn auth_middleware(
    State(ctx): State<AppContext>,
    headers: HeaderMap,
    request: axum::extract::Request,
    next: axum::middleware::Next,
) -> axum::response::Response {
    let config = ctx.config.read().clone();
    if !authorize(&headers, &config) {
        return (StatusCode::UNAUTHORIZED, "invalid token").into_response();
    }
    next.run(request).await
}

pub async fn start_server(ctx: AppContext, port: u16) -> Result<()> {
    // Claim/release are public: local-only IPC, needed before Electron may have a token,
    // and must never 401/404 or the daemon falls back to its own password dialog.
    let public_routes = Router::new()
        .route("/status", get(get_status))
        .route("/external-unlock/claim", post(claim_external_unlock))
        .route("/external-unlock/release", post(release_external_unlock));

    let protected = Router::new()
        .route("/config", get(get_config).put(update_config))
        .route("/password", post(set_password))
        .route("/arm", post(arm))
        .route("/disarm", post(disarm))
        .route("/disarm-password", post(disarm_with_password))
        .route("/disable-protection", post(disable_protection))
        .route("/test-alarm", post(test_alarm))
        .route("/simulate-lid-close", post(simulate_lid_close))
        .layer(axum::middleware::from_fn_with_state(
            ctx.clone(),
            auth_middleware,
        ));

    let app = Router::new()
        .merge(public_routes)
        .merge(protected)
        .with_state(ctx.clone());

    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .with_context(|| format!("failed to bind IPC server on {addr}"))?;

    let port_file = AppConfig::port_file_path()?;
    fs::write(&port_file, port.to_string())?;

    let pid_file = AppConfig::pid_file_path()?;
    fs::write(&pid_file, std::process::id().to_string())?;

    tracing::info!("IPC server listening on http://{addr}");
    axum::serve(listener, app).await.context("IPC server error")?;
    Ok(())
}

async fn get_status(State(ctx): State<AppContext>) -> Json<StatusResponse> {
    let config = ctx.config.read();
    let state = ctx.state.read();
    Json(StatusResponse {
        version: DAEMON_VERSION,
        state: state.state,
        lid_closed: state.lid_closed,
        is_docked: state.is_docked,
        alarming: state.is_alarming(),
        password_is_set: config.password_is_set(),
        enabled: config.enabled,
    })
}

async fn get_config(State(ctx): State<AppContext>) -> Json<PublicConfig> {
    Json(PublicConfig::from(&*ctx.config.read()))
}

async fn update_config(
    State(ctx): State<AppContext>,
    Json(body): Json<UpdateConfigRequest>,
) -> Result<StatusCode, StatusCode> {
    {
        let mut config = ctx.config.write();
        if let Some(enabled) = body.enabled {
            config.enabled = enabled;
        }
        if let Some(volume) = body.volume {
            config.volume = volume.clamp(0.0, 1.0);
        }
        if let Some(sound_path) = body.sound_path {
            config.sound_path = sound_path;
        }
        if let Some(skip) = body.skip_when_docked {
            config.skip_when_docked = skip;
        }
        if let Some(override_system_volume) = body.override_system_volume {
            config.override_system_volume = override_system_volume;
        }
        if let Some(override_volume_percent) = body.override_volume_percent {
            config.override_volume_percent = clamp_override_volume_percent(override_volume_percent);
        }
        config.save().map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    }
    Ok(StatusCode::OK)
}

async fn set_password(
    State(ctx): State<AppContext>,
    Json(body): Json<PasswordRequest>,
) -> Result<StatusCode, StatusCode> {
    let mut config = ctx.config.write();
    if config.password_is_set() {
        let current = body.current_password.as_deref().unwrap_or("");
        if !config.verify_password(current) {
            return Err(StatusCode::UNAUTHORIZED);
        }
    }
    if body.new_password.len() < 4 {
        return Err(StatusCode::BAD_REQUEST);
    }
    config
        .set_password(&body.new_password)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    config.save().map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(StatusCode::OK)
}

async fn arm(State(ctx): State<AppContext>) -> Result<StatusCode, StatusCode> {
    ctx.events
        .send(DaemonEvent::Arm)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(StatusCode::OK)
}

async fn disarm(State(ctx): State<AppContext>) -> Result<StatusCode, StatusCode> {
    ctx.events
        .send(DaemonEvent::Disarm)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(StatusCode::OK)
}

async fn disarm_with_password(
    State(ctx): State<AppContext>,
    Json(body): Json<DisarmPasswordRequest>,
) -> Result<StatusCode, StatusCode> {
    if !ctx.config.read().verify_password(&body.password) {
        return Err(StatusCode::UNAUTHORIZED);
    }

    ctx.events
        .send(DaemonEvent::StopAlarm { from_password: true })
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(StatusCode::OK)
}

async fn disable_protection(
    State(ctx): State<AppContext>,
    Json(body): Json<DisarmPasswordRequest>,
) -> Result<StatusCode, StatusCode> {
    {
        let mut config = ctx.config.write();
        if !config.verify_password(&body.password) {
            return Err(StatusCode::UNAUTHORIZED);
        }
        config.enabled = false;
        config.save().map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    }

    ctx.events
        .send(DaemonEvent::Disarm)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(StatusCode::OK)
}

async fn test_alarm(State(ctx): State<AppContext>) -> Result<StatusCode, StatusCode> {
    ctx.events
        .send(DaemonEvent::TestAlarm)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(StatusCode::OK)
}

async fn simulate_lid_close(State(ctx): State<AppContext>) -> Result<StatusCode, StatusCode> {
    ctx.events
        .send(DaemonEvent::SimulateLidClose)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(StatusCode::OK)
}

async fn claim_external_unlock(State(ctx): State<AppContext>) -> StatusCode {
    let was_claimed = external_unlock_is_claimed(&ctx.external_unlock_until_ms);
    refresh_external_unlock_claim(&ctx.external_unlock_until_ms);
    if !was_claimed {
        tracing::info!("external unlock UI claimed");
    }
    StatusCode::OK
}

async fn release_external_unlock(State(ctx): State<AppContext>) -> StatusCode {
    clear_external_unlock_claim(&ctx.external_unlock_until_ms);
    tracing::info!("external unlock UI released");
    StatusCode::OK
}
