use anyhow::{Context, Result};
use argon2::{
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use rand::rngs::OsRng;
use directories::BaseDirs;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

pub const CONFIG_DIR_NAME: &str = "lid-close-alarm";
pub const DAEMON_VERSION: &str = env!("CARGO_PKG_VERSION");

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppConfig {
    #[serde(default = "default_enabled")]
    pub enabled: bool,
    #[serde(default = "default_volume")]
    pub volume: f32,
    #[serde(default)]
    pub sound_path: Option<String>,
    #[serde(default = "default_skip_when_docked")]
    pub skip_when_docked: bool,
    #[serde(default = "default_override_system_volume")]
    pub override_system_volume: bool,
    #[serde(default = "default_override_volume_percent")]
    pub override_volume_percent: u8,
    #[serde(default)]
    pub password_hash: Option<String>,
    #[serde(default)]
    pub ipc_token: Option<String>,
    #[serde(default)]
    pub ipc_port: Option<u16>,
}

fn default_enabled() -> bool {
    true
}

fn default_volume() -> f32 {
    1.0
}

fn default_skip_when_docked() -> bool {
    true
}

fn default_override_system_volume() -> bool {
    true
}

fn default_override_volume_percent() -> u8 {
    100
}

pub fn clamp_override_volume_percent(percent: u8) -> u8 {
    percent.clamp(1, 100)
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            enabled: default_enabled(),
            volume: default_volume(),
            sound_path: None,
            skip_when_docked: default_skip_when_docked(),
            override_system_volume: default_override_system_volume(),
            override_volume_percent: default_override_volume_percent(),
            password_hash: None,
            ipc_token: None,
            ipc_port: None,
        }
    }
}

impl AppConfig {
    pub fn config_dir() -> Result<PathBuf> {
        let base = BaseDirs::new().context("could not resolve base directories")?;
        Ok(base.config_dir().join(CONFIG_DIR_NAME))
    }

    pub fn config_path() -> Result<PathBuf> {
        Ok(Self::config_dir()?.join("config.toml"))
    }

    pub fn port_file_path() -> Result<PathBuf> {
        Ok(Self::config_dir()?.join("daemon.port"))
    }

    pub fn pid_file_path() -> Result<PathBuf> {
        Ok(Self::config_dir()?.join("daemon.pid"))
    }

    pub fn log_file_path() -> Result<PathBuf> {
        Ok(Self::config_dir()?.join("daemon.log"))
    }

    fn migrate_legacy_config(target: &PathBuf) -> Result<()> {
        let Some(base) = BaseDirs::new() else {
            return Ok(());
        };
        let legacy_dir = base.config_dir().join("lidclosealarm");
        let legacy_config = legacy_dir.join("config.toml");
        if !legacy_config.exists() {
            return Ok(());
        }

        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent)?;
        }
        fs::copy(&legacy_config, target)?;

        if let Some(parent) = target.parent() {
            for name in ["daemon.port", "daemon.pid", "daemon.log", "alarm.wav"] {
                let legacy_file = legacy_dir.join(name);
                if legacy_file.exists() {
                    let _ = fs::copy(&legacy_file, parent.join(name));
                }
            }
        }

        Ok(())
    }

    pub fn load() -> Result<Self> {
        let path = Self::config_path()?;
        if !path.exists() {
            Self::migrate_legacy_config(&path)?;
        }
        if !path.exists() {
            let config = Self::default();
            config.save()?;
            return Ok(config);
        }

        let contents = fs::read_to_string(&path)
            .with_context(|| format!("failed to read config at {}", path.display()))?;
        let mut config: Self = toml::from_str(&contents).context("failed to parse config")?;
        config.override_volume_percent =
            clamp_override_volume_percent(config.override_volume_percent);
        config.ensure_ipc_token();
        Ok(config)
    }

    pub fn save(&self) -> Result<()> {
        let path = Self::config_path()?;
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                if parent.exists() {
                    fs::set_permissions(parent, fs::Permissions::from_mode(0o700))?;
                }
            }
        }

        let contents = toml::to_string_pretty(self).context("failed to serialize config")?;
        fs::write(&path, contents)
            .with_context(|| format!("failed to write config at {}", path.display()))?;

        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&path, fs::Permissions::from_mode(0o600))?;
        }

        Ok(())
    }

    pub fn ensure_ipc_token(&mut self) {
        if self.ipc_token.is_none() {
            self.ipc_token = Some(uuid::Uuid::new_v4().to_string());
        }
    }

    pub fn password_is_set(&self) -> bool {
        self.password_hash.as_ref().is_some_and(|h| !h.is_empty())
    }

    pub fn set_password(&mut self, password: &str) -> Result<()> {
        let salt = SaltString::generate(&mut OsRng);
        let hash = Argon2::default()
            .hash_password(password.as_bytes(), &salt)
            .map_err(|e| anyhow::anyhow!("failed to hash password: {e}"))?
            .to_string();
        self.password_hash = Some(hash);
        Ok(())
    }

    #[allow(dead_code)]
    pub fn reset_security_state(&mut self) {
        self.password_hash = None;
        self.enabled = false;
    }

    pub fn verify_password(&self, password: &str) -> bool {
        let Some(hash) = &self.password_hash else {
            return false;
        };
        let parsed = match PasswordHash::new(hash) {
            Ok(h) => h,
            Err(_) => return false,
        };
        Argon2::default()
            .verify_password(password.as_bytes(), &parsed)
            .is_ok()
    }

    pub fn resolve_sound_path(&self) -> PathBuf {
        if let Some(path) = &self.sound_path {
            let p = PathBuf::from(path);
            if p.exists() {
                return p;
            }
        }

        if let Ok(config_dir) = Self::config_dir() {
            let custom = config_dir.join("alarm.wav");
            if custom.exists() {
                return custom;
            }
        }

        let candidates = [
            PathBuf::from("assets/default-alarm.wav"),
            PathBuf::from("default-alarm.wav"),
        ];

        if let Ok(exe) = std::env::current_exe() {
            if let Some(parent) = exe.parent() {
                for name in ["default-alarm.wav", "../Resources/default-alarm.wav"] {
                    let bundled = parent.join(name);
                    if bundled.exists() {
                        return bundled;
                    }
                }
            }
        }

        for candidate in candidates {
            if candidate.exists() {
                return candidate;
            }
        }

        PathBuf::from("assets/default-alarm.wav")
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PublicConfig {
    pub enabled: bool,
    pub volume: f32,
    pub sound_path: Option<String>,
    pub skip_when_docked: bool,
    pub override_system_volume: bool,
    pub override_volume_percent: u8,
    pub password_is_set: bool,
}

impl From<&AppConfig> for PublicConfig {
    fn from(config: &AppConfig) -> Self {
        Self {
            enabled: config.enabled,
            volume: config.volume,
            sound_path: config.sound_path.clone(),
            skip_when_docked: config.skip_when_docked,
            override_system_volume: config.override_system_volume,
            override_volume_percent: clamp_override_volume_percent(config.override_volume_percent),
            password_is_set: config.password_is_set(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn password_hash_roundtrip() {
        let mut config = AppConfig::default();
        config.set_password("secret123").unwrap();
        assert!(config.verify_password("secret123"));
        assert!(!config.verify_password("wrong"));
    }
}
