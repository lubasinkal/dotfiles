local wezterm = require("wezterm")
local act = wezterm.action
local config = wezterm.config_builder()

local is_windows = wezterm.target_triple:find("windows") ~= nil

-- Cyberdream, to match nvim. tmux takes its colours from this palette.
local c = {
	bg = "#16181a",
	fg = "#ffffff",
	grey = "#7b8496",
	line = "#3c4048",
	red = "#ff6e5e",
	green = "#5eff6c",
	yellow = "#f1ff5e",
	blue = "#5ea1ff",
	purple = "#bd5eff",
	cyan = "#5ef1ff",
}

config.colors = {
	foreground = c.fg,
	background = c.bg,
	cursor_bg = c.fg,
	cursor_fg = c.bg,
	cursor_border = c.fg,
	selection_bg = c.line,
	selection_fg = c.fg,
	split = c.line,
	ansi = { c.bg, c.red, c.green, c.yellow, c.blue, c.purple, c.cyan, c.fg },
	brights = { c.line, c.red, c.green, c.yellow, c.blue, c.purple, c.cyan, c.fg },
	tab_bar = {
		background = c.bg,
		active_tab = { bg_color = c.bg, fg_color = c.blue, intensity = "Bold" },
		inactive_tab = { bg_color = c.bg, fg_color = c.grey },
		inactive_tab_hover = { bg_color = c.line, fg_color = c.fg },
		new_tab = { bg_color = c.bg, fg_color = c.grey },
		new_tab_hover = { bg_color = c.line, fg_color = c.fg },
	},
}

-- Window: borderless, translucent, no clutter (tmux owns the status line)
config.window_background_opacity = 0.85
config.window_decorations = "RESIZE"
config.window_padding = { left = 8, right = 8, top = 4, bottom = 4 }
config.hide_tab_bar_if_only_one_tab = true
config.use_fancy_tab_bar = false
config.enable_scroll_bar = false
config.inactive_pane_hsb = { saturation = 0.9, brightness = 0.6 }
config.default_cursor_style = "BlinkingBar"
config.window_close_confirmation = "NeverPrompt"
config.font_size = 13

-- Keys: Ctrl+Shift for terminal panes/tabs/clipboard (mirrors Ghostty and
-- Herdr). Bare Alt and bare Ctrl pass through to the shell and apps (fzf
-- Alt+C/Ctrl+R/T, nvim Alt+J/K and Ctrl+V); a nested mux (tmux/Herdr
-- Ctrl+B prefix) owns pane ops there. See README "Key ownership".
config.keys = {
	{ key = "o", mods = "CTRL|SHIFT", action = act.SplitHorizontal({ domain = "CurrentPaneDomain" }) },
	{ key = "e", mods = "CTRL|SHIFT", action = act.SplitVertical({ domain = "CurrentPaneDomain" }) },
	{ key = "h", mods = "CTRL|SHIFT", action = act.ActivatePaneDirection("Left") },
	{ key = "l", mods = "CTRL|SHIFT", action = act.ActivatePaneDirection("Right") },
	{ key = "k", mods = "CTRL|SHIFT", action = act.ActivatePaneDirection("Up") },
	{ key = "j", mods = "CTRL|SHIFT", action = act.ActivatePaneDirection("Down") },
	{ key = "t", mods = "CTRL|SHIFT", action = act.SpawnTab("CurrentPaneDomain") },
	{ key = "w", mods = "CTRL|SHIFT", action = act.CloseCurrentTab({ confirm = false }) },
	{ key = "x", mods = "CTRL|SHIFT", action = act.CloseCurrentPane({ confirm = false }) },
	{ key = "PageDown", mods = "CTRL|SHIFT", action = act.ActivateTabRelative(1) },
	{ key = "PageUp", mods = "CTRL|SHIFT", action = act.ActivateTabRelative(-1) },
	{ key = "r", mods = "CTRL|SHIFT", action = act.ReloadConfiguration },
	{ key = "c", mods = "CTRL|SHIFT", action = act.CopyTo("Clipboard") },
	{ key = "v", mods = "CTRL|SHIFT", action = act.PasteFrom("Clipboard") },
	{ key = "Insert", mods = "CTRL", action = act.CopyTo("Clipboard") },
	{ key = "Insert", mods = "SHIFT", action = act.PasteFrom("Clipboard") },
}

-- Windows shell discovery. System32\bash.exe is the WSL launcher and
-- WindowsApps\*.exe are Store stubs, so neither counts as a real install.
local function exists(path)
	local f = io.open(path, "r")
	if f then
		f:close()
		return true
	end
	return false
end

local function which(exe)
	for dir in (os.getenv("PATH") or ""):gmatch("[^;]+") do
		local lower = dir:lower()
		if not lower:find("\\windows\\system32", 1, true) and not lower:find("windowsapps", 1, true) then
			local path = dir:gsub("[\\/]+$", "") .. "\\" .. exe
			if exists(path) then
				return path
			end
		end
	end
end

local function first_existing(paths)
	for _, p in ipairs(paths) do
		if p and exists(p) then
			return p
		end
	end
end

if is_windows then
	local pf = os.getenv("ProgramFiles") or "C:\\Program Files"
	local local_app = os.getenv("LOCALAPPDATA") or ""
	local home = os.getenv("USERPROFILE") or ""

	local bash = first_existing({
		pf .. "\\Git\\bin\\bash.exe",
		pf .. "\\Git\\usr\\bin\\bash.exe",
		local_app .. "\\Programs\\Git\\bin\\bash.exe",
		home .. "\\scoop\\apps\\git\\current\\bin\\bash.exe",
	}) or which("bash.exe")
	local pwsh = which("pwsh.exe")

	config.font = wezterm.font("SpaceMono Nerd Font", { weight = "Medium" })
	if bash then
		config.default_prog = { bash, "--login", "-i" }
	elseif pwsh then
		config.default_prog = { pwsh, "-NoLogo" }
	end

	config.launch_menu = {}
	if bash then
		table.insert(config.launch_menu, { label = "Bash", args = { bash, "--login", "-i" } })
	end
	if pwsh then
		table.insert(config.launch_menu, { label = "PowerShell", args = { pwsh, "-NoLogo" } })
	end
	table.insert(config.launch_menu, { label = "CMD", args = { "cmd.exe" } })

	-- Hex dictation pastes with Ctrl+Shift+V (hex setting paste_with_shift);
	-- bound above. Bare Ctrl+V stays with the app (nvim visual-block etc.).
else
	config.font = wezterm.font_with_fallback({ "SpaceMono Nerd Font Mono", "Symbols Nerd Font Mono" })
	config.wayland_window_background_blur = true
end

return config
