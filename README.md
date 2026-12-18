# Dotfiles

Managed with [GNU Stow](https://www.gnu.org/software/stow/). Each top-level directory is a "package" whose internal structure mirrors your home directory.

## Packages

| Package | Contents |
|---|---|
| `bash/` | `.bashrc` — Windows/Git Bash shell (vi mode, fzf, zoxide, starship) |
| `doom/` | `.config/doom/` — Doom Emacs config (git submodule → [lubasinkal/doom](https://github.com/lubasinkal/doom)) |
| `ghostty/` | `.config/ghostty/` — terminal emulator config + theme |
| `git/` | `.gitconfig` |
| `herdr/` | `.config/herdr/config.toml` — agent multiplexer config |
| `herdr-app/` | `.config/herdr-app/` — Herdr app: tmux-style `Ctrl-b` prefix keys, agent board layout + mods |
| `mise/` | `.config/mise/config.toml` — tool versions (fzf, nvim, starship, …) |
| `noctalia/` | `.local/state/noctalia/settings.toml` — shell settings (Linux) |
| `niri/` | `.config/niri/config.kdl` — Wayland compositor config |
| `nvim/` | `.config/nvim/` — Neovim config (git submodule → [lubasinkal/nvim](https://github.com/lubasinkal/nvim)) |
| `opencode/` | `.config/opencode/opencode.json` — global opencode config (MCP servers, LSP) |
| `pi/` | `.pi/` — pi coding agent configuration (agents, extensions, prompts) |
| `starship/` | `.config/starship.toml` |
| `tmux/` | `.config/tmux/tmux.conf` — Vesper-inspired theme, vim navigation, TPM plugins |
| `vicinae/` | `.config/vicinae/settings.json` + themes — launcher |
| `wezterm/` | `.wezterm.lua` — terminal emulator config (Windows) |
| `yazi/` | `.config/yazi/` — file manager config |
| `zennotes/` | `.config/zennotes/themes/cyberdream/` — custom ZenNotes theme (desktop app), plus `zennotes-web.user.css` for Stylus when using the Docker/web app |
| `zsh/` | `.zshrc`, `.zshenv` — Linux shell (zinit, fzf/fzf-tab, zoxide, starship) |

## Key ownership

One scheme across all layers, so a chord means the same thing in every stack (WezTerm+bash, Herdr, Ghostty+tmux+zsh). Outermost layers must not eat chords the innermost app needs:

| Layer | Owns | Chords |
|---|---|---|
| WM (niri, Linux) | windows, workspaces, launchers | `Super`/`Mod` (+`Ctrl`/`Shift`) |
| Terminal (WezTerm, Ghostty, Herdr app) | tabs, splits, zoom, clipboard | `Ctrl+Shift+letter/PageUp/PageDown`, `Ctrl+Insert`/`Shift+Insert`; Herdr also `Ctrl+1–9`, `Ctrl+Tab`, `Ctrl+Alt+1–9` (spaces) |
| Mux (tmux, Herdr tmux-prefix mod) | panes, windows, sessions | `Ctrl+B` prefix, then key; resize/swap on `Alt+Shift+HJKL` |
| App (shell, nvim, yazi, agents) | everything else | bare `Ctrl` and bare `Alt` — shell: fzf `Ctrl+R` history, `Ctrl+T` files, `Alt+C` cd, `Ctrl+P/N` prefix history search; nvim: `Alt+J/K` move lines, `Ctrl+HJKL` windows, `Ctrl+V` visual block |

Rules that fall out of this:

- **Bare `Alt+letter` is never bound by a terminal or mux.** It is shell/meta (`Alt+C` fzf-cd) and nvim (`Alt+J/K`). Pane focus lives on the mux prefix (`Ctrl+B` then `HJKL`, already in tmux and Herdr) or `Ctrl+Shift+HJKL` in a bare terminal.
- **Bare `Ctrl+V` is not paste.** Clipboard paste is `Ctrl+Shift+V` (also what Hex uses with `paste_with_shift=true` → `hex settings set paste_with_shift true`). `Ctrl+V` belongs to nvim visual-block, fzf-lua `Ctrl+V` jump, tmux copy-mode rectangle, and shell quoted-insert. Herdr image paste is `Ctrl+Alt+P`.
- **One mux at a time.** Don't nest tmux inside Herdr (or vice versa): both want the `Ctrl+B` prefix. Herdr's tmux-prefix mod passes a second `Ctrl+B` through by design — that is the only supported nesting.
- Terminal *defaults* stay enabled in WezTerm/Ghostty; when you add a custom chord, check it doesn't shadow an app chord above (this table wins over any default).

## Install

On a new machine:

```bash
git clone --recursive https://github.com/lubasinkal/dotfiles.git ~/dotfiles
cd ~/dotfiles
./install.sh
```

The script previews every package before changing anything and asks you to confirm. To undo the links, run `./install.sh --delete` and type `DELETE` at the confirmation prompt.

If the preview reports a conflict, a real file already exists at the target path — move or back it up first, then re-run. The installer only manages dotfile links; it does not install system packages or applications.

After Stow succeeds, the installer initializes Git submodules and installs TPM if it is not already present. To install tmux plugins, open tmux and press prefix (Ctrl-b) + Shift-i.

If you use Opencode secrets, create the untracked `~/.config/opencode/secrets.sh` file with your real values. `.zshrc` sources it automatically if present. Sensitive values in `opencode.json` are referenced as `{env:VAR}` placeholders.

## Adding a new tool

1. Move its config into a new package, mirroring the home path:
   ```bash
   mkdir -p tool/.config/tool
   mv ~/.config/tool/* tool/.config/tool/
   ```
2. Stow it:
   ```bash
   cd ~/dotfiles && stow tool
   ```

To remove one: `stow -D tool`, then delete the directory if desired.
