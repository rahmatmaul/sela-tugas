use serde::{Deserialize, Serialize};

pub const IDLE_WIDTH_LOGICAL: u32 = 240;
pub const IDLE_HEIGHT_LOGICAL: u32 = 32;
pub const EXPANDED_WIDTH_LOGICAL: u32 = 740;
pub const EXPANDED_HEIGHT_LOGICAL: u32 = 290;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct NotchDimensions {
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct MonitorGeometry {
    pub origin_x: i32,
    pub origin_y: i32,
    pub physical_width: u32,
    pub physical_height: u32,
    pub scale_factor: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct WindowPlacement {
    pub physical_x: i32,
    pub physical_y: i32,
    pub physical_width: u32,
    pub physical_height: u32,
}

pub fn dimensions_for_state(expanded: bool) -> NotchDimensions {
    if expanded {
        NotchDimensions {
            width: EXPANDED_WIDTH_LOGICAL,
            height: EXPANDED_HEIGHT_LOGICAL,
        }
    } else {
        NotchDimensions {
            width: IDLE_WIDTH_LOGICAL,
            height: IDLE_HEIGHT_LOGICAL,
        }
    }
}

/// Computes the exact physical top-center placement of the Sela Notch window
/// for any monitor resolution and Windows DPI scaling (100%, 125%, 150%, etc.).
pub fn compute_top_center_placement(
    monitor: MonitorGeometry,
    expanded: bool,
) -> WindowPlacement {
    let logical = dimensions_for_state(expanded);
    let scale = if monitor.scale_factor > 0.0 {
        monitor.scale_factor
    } else {
        1.0
    };

    let desired_w = (f64::from(logical.width) * scale).round() as u32;
    let desired_h = (f64::from(logical.height) * scale).round() as u32;

    // Never exceed the monitor width on ultra-compact displays
    let clamped_w = desired_w.min(monitor.physical_width);
    let clamped_h = desired_h.min(monitor.physical_height);

    let offset_x = ((monitor.physical_width.saturating_sub(clamped_w)) / 2) as i32;

    WindowPlacement {
        physical_x: monitor.origin_x + offset_x,
        physical_y: monitor.origin_y,
        physical_width: clamped_w,
        physical_height: clamped_h,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn centers_notch_on_1366x768_at_100_percent_dpi() {
        let monitor = MonitorGeometry {
            origin_x: 0,
            origin_y: 0,
            physical_width: 1366,
            physical_height: 768,
            scale_factor: 1.0,
        };

        let idle = compute_top_center_placement(monitor, false);
        assert_eq!(idle.physical_width, 240);
        assert_eq!(idle.physical_height, 32);
        assert_eq!(idle.physical_x, 563);
        assert_eq!(idle.physical_y, 0);

        let expanded = compute_top_center_placement(monitor, true);
        assert_eq!(expanded.physical_width, 740);
        assert_eq!(expanded.physical_height, 290);
        assert_eq!(expanded.physical_x, 313);
        assert_eq!(expanded.physical_y, 0);
    }

    #[test]
    fn centers_notch_on_1920x1080_at_125_percent_dpi() {
        let monitor = MonitorGeometry {
            origin_x: 0,
            origin_y: 0,
            physical_width: 1920,
            physical_height: 1080,
            scale_factor: 1.25,
        };

        let idle = compute_top_center_placement(monitor, false);
        assert_eq!(idle.physical_width, 300);
        assert_eq!(idle.physical_height, 40);
        assert_eq!(idle.physical_x, 810);
        assert_eq!(idle.physical_y, 0);

        let expanded = compute_top_center_placement(monitor, true);
        assert_eq!(expanded.physical_width, 925);
        assert_eq!(expanded.physical_height, 363);
        assert_eq!(expanded.physical_x, 497);
        assert_eq!(expanded.physical_y, 0);
    }

    #[test]
    fn centers_notch_on_2560x1440_at_150_percent_dpi_and_secondary_origin() {
        let monitor = MonitorGeometry {
            origin_x: 1920,
            origin_y: 0,
            physical_width: 2560,
            physical_height: 1440,
            scale_factor: 1.5,
        };

        let idle = compute_top_center_placement(monitor, false);
        assert_eq!(idle.physical_width, 360);
        assert_eq!(idle.physical_height, 48);
        assert_eq!(idle.physical_x, 1920 + 1100);
        assert_eq!(idle.physical_y, 0);

        let expanded = compute_top_center_placement(monitor, true);
        assert_eq!(expanded.physical_width, 1110);
        assert_eq!(expanded.physical_height, 435);
        assert_eq!(expanded.physical_x, 1920 + 725);
        assert_eq!(expanded.physical_y, 0);
    }
}
