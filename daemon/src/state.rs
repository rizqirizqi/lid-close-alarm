use serde::Serialize;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum DaemonState {
    Disarmed,
    Armed,
    Alarming,
    Cooldown,
}

#[derive(Debug, Clone)]
pub struct StateMachine {
    pub state: DaemonState,
    pub lid_closed: bool,
    pub is_docked: bool,
    cooldown_until: Option<Instant>,
}

impl Default for StateMachine {
    fn default() -> Self {
        Self {
            state: DaemonState::Disarmed,
            lid_closed: false,
            is_docked: false,
            cooldown_until: None,
        }
    }
}

impl StateMachine {
    pub const COOLDOWN: Duration = Duration::from_secs(2);

    pub fn should_trigger_alarm(
        &self,
        enabled: bool,
        password_is_set: bool,
        skip_when_docked: bool,
    ) -> bool {
        if self.state != DaemonState::Armed {
            return false;
        }
        if !enabled || !password_is_set || !self.lid_closed {
            return false;
        }
        if skip_when_docked && self.is_docked {
            return false;
        }
        true
    }

    pub fn tick_cooldown(&mut self) {
        if self.state == DaemonState::Cooldown {
            if self
                .cooldown_until
                .is_some_and(|until| Instant::now() >= until)
            {
                self.state = DaemonState::Armed;
                self.cooldown_until = None;
            }
        }
    }

    pub fn set_armed(&mut self, armed: bool) {
        if armed {
            if self.state == DaemonState::Disarmed || self.state == DaemonState::Cooldown {
                self.state = DaemonState::Armed;
                self.cooldown_until = None;
            }
        } else {
            self.state = DaemonState::Disarmed;
            self.cooldown_until = None;
        }
    }

    pub fn start_alarm(&mut self) {
        self.state = DaemonState::Alarming;
    }

    pub fn disarm_with_password(&mut self) {
        self.state = DaemonState::Armed;
        self.cooldown_until = Some(Instant::now() + Self::COOLDOWN);
        // Transition to cooldown first to debounce
        self.state = DaemonState::Cooldown;
    }

    pub fn is_alarming(&self) -> bool {
        self.state == DaemonState::Alarming
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn trigger_requires_armed_lid_and_password() {
        let mut sm = StateMachine::default();
        sm.set_armed(true);
        sm.lid_closed = true;
        assert!(sm.should_trigger_alarm(true, true, true));
        assert!(!sm.should_trigger_alarm(true, false, true));
        sm.is_docked = true;
        assert!(!sm.should_trigger_alarm(true, true, true));
        assert!(sm.should_trigger_alarm(true, true, false));
    }
}
