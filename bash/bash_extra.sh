# Optional Git Bash / tool-specific shims (sourced by ~/.bashrc)

# pi: point directly to the real dotfiles folder (mkdir fails through ~/.pi symlink on Windows).
if [[ -d "$HOME/dotfiles/pi/.pi/agent" ]]; then
  pi_agent_dir="$HOME/dotfiles/pi/.pi/agent"
  if command -v cygpath >/dev/null; then
    pi_agent_dir="$(cygpath -m "$pi_agent_dir")"
  fi
  export PI_CODING_AGENT_DIR="$pi_agent_dir"
  unset pi_agent_dir
fi

# Hex CLI ships as hex.com, which Git Bash does not resolve from PATH.
if [[ -n "${APPDATA:-}" && -f "$APPDATA/hex/bin/hex.com" ]]; then
  hex() { "$APPDATA/hex/bin/hex.com" "$@"; }
fi

# Update globally installed Bun packages.
if command -v bun >/dev/null; then
  alias bunupdate='(cd "$HOME/.bun/install/global" && bun update --latest)'
fi
