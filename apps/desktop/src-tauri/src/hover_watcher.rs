use crate::notch_window::{compute_top_center_placement, MonitorGeometry};

pub const DEFAULT_ENTER_DEBOUNCE_MS: u64 = 180;
pub const DEFAULT_LEAVE_DELAY_MS: u64 = 350;
pub const DEFAULT_HOTZONE_WIDTH_LOGICAL: u32 = 260;
pub const DEFAULT_HOTZONE_HEIGHT_LOGICAL: u32 = 8;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HoverTransition {
    None,
    Expand,
    Collapse,
}

#[derive(Debug, Clone, Copy)]
pub struct HoverConfig {
    pub enter_debounce_ms: u64,
    pub leave_delay_ms: u64,
    pub hotzone_width_logical: u32,
    pub hotzone_height_logical: u32,
}

impl Default for HoverConfig {
    fn default() -> Self {
        Self {
            enter_debounce_ms: DEFAULT_ENTER_DEBOUNCE_MS,
            leave_delay_ms: DEFAULT_LEAVE_DELAY_MS,
            hotzone_width_logical: DEFAULT_HOTZONE_WIDTH_LOGICAL,
            hotzone_height_logical: DEFAULT_HOTZONE_HEIGHT_LOGICAL,
        }
    }
}

/// Deterministic anti-accidental-trigger hover state machine.
/// Prevents opening the notch when the user briefly sweeps across browser tabs.
#[derive(Debug, Clone)]
pub struct HoverStateMachine {
    config: HoverConfig,
    expanded: bool,
    input_locked: bool,
    enter_since_ms: Option<u64>,
    leave_since_ms: Option<u64>,
}

impl HoverStateMachine {
    pub fn new(config: HoverConfig) -> Self {
        Self {
            config,
            expanded: false,
            input_locked: false,
            enter_since_ms: None,
            leave_since_ms: None,
        }
    }

    pub fn is_expanded(&self) -> bool {
        self.expanded
    }

    pub fn set_expanded(&mut self, expanded: bool) {
        self.expanded = expanded;
        self.enter_since_ms = None;
        self.leave_since_ms = None;
    }

    pub fn set_input_locked(&mut self, locked: bool) {
        self.input_locked = locked;
        if locked {
            self.leave_since_ms = None;
        }
    }

    pub fn is_in_top_center_hotzone(&self, cursor_x: i32, cursor_y: i32, monitor: MonitorGeometry) -> bool {
        let scale = if monitor.scale_factor > 0.0 {
            monitor.scale_factor
        } else {
            1.0
        };
        let zone_w = (f64::from(self.config.hotzone_width_logical) * scale).round() as i32;
        let zone_h = (f64::from(self.config.hotzone_height_logical) * scale).round().max(4.0) as i32;
        let center_x = monitor.origin_x + (monitor.physical_width as i32 / 2);
        let left = center_x - (zone_w / 2);
        let right = left + zone_w;
        let top = monitor.origin_y;
        let bottom = top + zone_h;

        cursor_x >= left && cursor_x <= right && cursor_y >= top && cursor_y <= bottom
    }

    pub fn is_inside_expanded_bounds(&self, cursor_x: i32, cursor_y: i32, monitor: MonitorGeometry) -> bool {
        let box_rect = compute_top_center_placement(monitor, true);
        let right = box_rect.physical_x + box_rect.physical_width as i32;
        let bottom = box_rect.physical_y + box_rect.physical_height as i32;
        cursor_x >= box_rect.physical_x
            && cursor_x <= right
            && cursor_y >= box_rect.physical_y
            && cursor_y <= bottom
    }

    pub fn tick(
        &mut self,
        cursor_x: i32,
        cursor_y: i32,
        monitor: MonitorGeometry,
        now_ms: u64,
    ) -> HoverTransition {
        if !self.expanded {
            if self.is_in_top_center_hotzone(cursor_x, cursor_y, monitor) {
                match self.enter_since_ms {
                    None => {
                        self.enter_since_ms = Some(now_ms);
                        HoverTransition::None
                    }
                    Some(started) if now_ms.saturating_sub(started) >= self.config.enter_debounce_ms => {
                        self.expanded = true;
                        self.enter_since_ms = None;
                        self.leave_since_ms = None;
                        HoverTransition::Expand
                    }
                    Some(_) => HoverTransition::None,
                }
            } else {
                self.enter_since_ms = None;
                HoverTransition::None
            }
        } else {
            if self.input_locked || self.is_inside_expanded_bounds(cursor_x, cursor_y, monitor) {
                self.leave_since_ms = None;
                return HoverTransition::None;
            }
            match self.leave_since_ms {
                None => {
                    self.leave_since_ms = Some(now_ms);
                    HoverTransition::None
                }
                Some(started) if now_ms.saturating_sub(started) >= self.config.leave_delay_ms => {
                    self.expanded = false;
                    self.leave_since_ms = None;
                    HoverTransition::Collapse
                }
                Some(_) => HoverTransition::None,
            }
        }
    }
}

#[cfg(windows)]
pub fn read_cursor_position() -> Option<(i32, i32)> {
    use windows_sys::Win32::Foundation::POINT;
    use windows_sys::Win32::UI::WindowsAndMessaging::GetCursorPos;

    let mut pt = POINT { x: 0, y: 0 };
    let ok = unsafe { GetCursorPos(&mut pt) };
    if ok != 0 {
        Some((pt.x, pt.y))
    } else {
        None
    }
}

#[cfg(not(windows))]
pub fn read_cursor_position() -> Option<(i32, i32)> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hd_monitor() -> MonitorGeometry {
        MonitorGeometry {
            origin_x: 0,
            origin_y: 0,
            physical_width: 1920,
            physical_height: 1080,
            scale_factor: 1.0,
        }
    }

    #[test]
    fn ignores_brief_cursor_sweep_under_180ms() {
        let mut sm = HoverStateMachine::new(HoverConfig::default());
        let mon = hd_monitor();

        // Enter top-center hotzone at t=1000ms
        assert_eq!(sm.tick(960, 2, mon, 1000), HoverTransition::None);
        // Still inside at t=1120ms (< 180ms)
        assert_eq!(sm.tick(960, 2, mon, 1120), HoverTransition::None);
        // Cursor moves away to click a browser tab at t=1150ms
        assert_eq!(sm.tick(300, 12, mon, 1150), HoverTransition::None);
        assert!(!sm.is_expanded());
    }

    #[test]
    fn expands_after_180ms_and_collapses_after_350ms_outside() {
        let mut sm = HoverStateMachine::new(HoverConfig::default());
        let mon = hd_monitor();

        assert_eq!(sm.tick(960, 4, mon, 1000), HoverTransition::None);
        assert_eq!(sm.tick(960, 4, mon, 1180), HoverTransition::Expand);
        assert!(sm.is_expanded());

        // Cursor moves inside expanded card area (y=200) -> stays open
        assert_eq!(sm.tick(960, 200, mon, 1400), HoverTransition::None);
        assert!(sm.is_expanded());

        // Cursor leaves expanded area -> waits 350ms before collapsing
        assert_eq!(sm.tick(960, 500, mon, 1500), HoverTransition::None);
        assert_eq!(sm.tick(960, 500, mon, 1800), HoverTransition::None);
        assert_eq!(sm.tick(960, 500, mon, 1850), HoverTransition::Collapse);
        assert!(!sm.is_expanded());
    }

    #[test]
    fn input_lock_prevents_auto_collapse_while_typing() {
        let mut sm = HoverStateMachine::new(HoverConfig::default());
        let mon = hd_monitor();

        sm.set_expanded(true);
        sm.set_input_locked(true);

        assert_eq!(sm.tick(100, 600, mon, 2000), HoverTransition::None);
        assert_eq!(sm.tick(100, 600, mon, 5000), HoverTransition::None);
        assert!(sm.is_expanded());

        sm.set_input_locked(false);
        assert_eq!(sm.tick(100, 600, mon, 5100), HoverTransition::None);
        assert_eq!(sm.tick(100, 600, mon, 5450), HoverTransition::Collapse);
        assert!(!sm.is_expanded());
    }
}
