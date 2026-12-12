local wezterm = require("wezterm")
local act = wezterm.action
local config = wezterm.config_builder()

local is_windows = wezterm.target_triple:find("windows") ~= nil

-- ========= Appearance =========
config.color_scheme = "Hardcore"
config.colors = {
	cursor_bg = "#ffffff",
	cursor_border = "#ffffff",
	tab_bar = {
		background = "#000000",
		new_tab = { bg_color = "#000000", fg_color = "#ffffff" },
		active_tab = { bg_color = "#000000", fg_color = "#ffffff", intensity = "Bold" },
		inactive_tab = { bg_color = "#1e1e1e", fg_color = "#808080" },
	},
}
config.command_palette_bg_color = "#000000"
config.command_palette_rows = 10
config.use_fancy_tab_bar = false
config.window_padding = { left = 2, right = 2, top = 0, bottom = 0 }

-- ========= Cursor / behaviour =========
config.default_cursor_style = "BlinkingBar"
config.automatically_reload_config = true
config.use_resize_increments = true
config.window_close_confirmation = "NeverPrompt"
config.inactive_pane_hsb = { saturation = 0.9, brightness = 0.5 }

-- ========= Keys =========
config.keys = {
	-- Pane splitting
	{ key = "d", mods = "ALT", action = act.SplitHorizontal({ domain = "CurrentPaneDomain" }) },
	{ key = "v", mods = "ALT", action = act.SplitVertical({ domain = "CurrentPaneDomain" }) },

	-- Pane navigation
	{ key = "h", mods = "ALT", action = act.ActivatePaneDirection("Left") },
	{ key = "l", mods = "ALT", action = act.ActivatePaneDirection("Right") },
	{ key = "k", mods = "ALT", action = act.ActivatePaneDirection("Up") },
	{ key = "j", mods = "ALT", action = act.ActivatePaneDirection("Down") },

	-- Tab management
	{ key = "c", mods = "ALT", action = act.SpawnTab("CurrentPaneDomain") },
	{ key = "x", mods = "ALT", action = act.CloseCurrentPane({ confirm = false }) },
	{ key = "q", mods = "ALT", action = act.CloseCurrentTab({ confirm = false }) },
	{ key = "n", mods = "ALT", action = act.ActivateTabRelative(1) },
	{ key = "p", mods = "ALT", action = act.ActivateTabRelative(-1) },

	-- Reload config
	{ key = "r", mods = "ALT", action = act.ReloadConfiguration },
}

-- ========= Platform =========
if is_windows then
	config.font = wezterm.font_with_fallback({
		{ family = "SpaceMono Nerd Font", weight = "Medium" },
	})
	config.font_size = 13
	config.window_background_opacity = 0.85
	config.window_decorations = "RESIZE"
	config.hide_tab_bar_if_only_one_tab = false
	config.enable_scroll_bar = true

	config.default_prog = { "C:/Program Files/Git/usr/bin/bash.exe" }
	config.default_domain = "local"
	config.launch_menu = {
		{ label = "Powershell", args = { "pwsh", "-NoLogo" } },
		{ label = "CMD", args = { "cmd" } },
		{ label = "Bash", args = { "C:/Program Files/Git/usr/bin/bash.exe", "--login", "-i" } },
	}

	-- Ctrl+v pastes the clipboard, so tools that paste with Ctrl+v (Hex dictation) work.
	table.insert(config.keys, { key = "v", mods = "CTRL", action = act.PasteFrom("Clipboard") })
else
	config.font = wezterm.font_with_fallback({
		{ family = "SpaceMono Nerd Font Mono", weight = "Regular" },
		"Symbols Nerd Font Mono",
	})
	config.font_size = 14.0
	config.window_background_opacity = 0.4
	config.wayland_window_background_blur = true
	config.hide_tab_bar_if_only_one_tab = true
	config.enable_scroll_bar = false
	config.window_padding = { left = 0, right = 0, top = 0, bottom = 0 }
end

-- No prompts on closing panes
wezterm.on("mux-is-process-stateful", function(_)
	return false
end)

return config
