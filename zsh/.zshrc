# Install Zinit on first run.
ZINIT_HOME="${XDG_DATA_HOME:-$HOME/.local/share}/zinit/zinit.git"
if [[ ! -d "$ZINIT_HOME/.git" ]]; then
  mkdir -p "${ZINIT_HOME:h}"
  git clone https://github.com/zdharma-continuum/zinit.git "$ZINIT_HOME"
fi
source "$ZINIT_HOME/zinit.zsh"

# Completion definitions must land in fpath before compinit scans it (compinit
# runs below, after the plugins that ship definitions — see the note there).
zinit light zsh-users/zsh-completions

HISTSIZE=50000
SAVEHIST=50000
HISTFILE="$HOME/.zsh_history"

# History behavior
setopt share_history
setopt hist_ignore_dups
setopt hist_ignore_space
setopt no_beep

export HISTORY_IGNORE="(&|[bf]g|c|clear|history|exit|q|pwd|* --help)"

# Vim operators and text objects. The plugin initializes on the first prompt
# and rewrites viins/vicmd, so restore the fzf, history-search and ^X^E
# bindings after it takes over — and on every mode switch. Bind explicitly
# instead of re-running `fzf --zsh`: that script also binds ^I to
# fzf-completion, which would clobber fzf-tab below. Widget functions come
# from the eval further down; bare Alt/Ctrl pass through Ghostty/tmux
# (README: key ownership).
zinit ice depth=1
zinit light jeffreytse/zsh-vi-mode

# Initialize completions after loading the plugins above (per Zinit's
# "Calling compinit" guidance; no turbo mode or cdreplay is used here, so a
# plain call suffices). It must still run before fzf-tab (it replaces the
# completion widget; its docs require compinit first) and before the bun/nvm
# completion sourcing below, which call compdef/bashcompinit.
autoload -Uz compinit
compinit

# ^X^E edits the current command line in $EDITOR (nvim, set below); in
# vicmd plain `v` does too, matching bash vi-command (visual mode: use V).
autoload -Uz edit-command-line
zle -N edit-command-line
bindkey -M emacs '^X^E' edit-command-line

zvm_after_init_commands+=(
  'bindkey -M viins "^R" fzf-history-widget'
  'bindkey -M vicmd "^R" fzf-history-widget'
  'bindkey -M viins "^T" fzf-file-widget'
  'bindkey -M vicmd "^T" fzf-file-widget'
  'bindkey -M viins "\ec" fzf-cd-widget'
  'bindkey -M vicmd "\ec" fzf-cd-widget'
  'bindkey -M viins "^P" history-search-backward'
  'bindkey -M vicmd "^P" history-search-backward'
  'bindkey -M viins "^N" history-search-forward'
  'bindkey -M vicmd "^N" history-search-forward'
  'bindkey -M viins "^X^E" edit-command-line'
  'bindkey -M vicmd "^X^E" edit-command-line'
  'bindkey -M vicmd "v" edit-command-line'
)
zvm_after_select_viins_commands+=(
  'bindkey -M viins "^R" fzf-history-widget'
  'bindkey -M viins "^T" fzf-file-widget'
  'bindkey -M viins "\ec" fzf-cd-widget'
  'bindkey -M viins "^P" history-search-backward'
  'bindkey -M viins "^N" history-search-forward'
  'bindkey -M viins "^X^E" edit-command-line'
)
zvm_after_select_vicmd_commands+=(
  'bindkey -M vicmd "^R" fzf-history-widget'
  'bindkey -M vicmd "^T" fzf-file-widget'
  'bindkey -M vicmd "\ec" fzf-cd-widget'
  'bindkey -M vicmd "^P" history-search-backward'
  'bindkey -M vicmd "^N" history-search-forward'
  'bindkey -M vicmd "^X^E" edit-command-line'
  'bindkey -M vicmd "v" edit-command-line'
)

alias c='clear'
alias reload='exec zsh'

# List the directory after every cd (chpwd is zsh's directory-change hook).
chpwd() {
  ls
}

if (( $+commands[nvim] )); then
  export EDITOR='nvim'
  export VISUAL='nvim'
  alias v='nvim'
fi

# Launch Yazi; `q` exits into the directory you were viewing.
if (( $+commands[yazi] )); then
  function y() {
    local tmp cwd; tmp="$(mktemp -t "yazi-cwd.XXXXXX")"
    command yazi "$@" --cwd-file="$tmp"
    IFS= read -r -d '' cwd < "$tmp"
    [ "$cwd" != "$PWD" ] && [ -d "$cwd" ] && builtin cd -- "$cwd" || builtin true
    command rm -f -- "$tmp"
  }
fi

if (( $+commands[bun] )); then
  alias bunupdate='(cd ~/.bun/install/global && bun update --latest)'
fi

if [[ -s "$HOME/.bun/_bun" ]]; then
  source "$HOME/.bun/_bun"
fi

if (( $+commands[zoxide] )); then
  unalias zi 2>/dev/null  # zinit defines `zi`, freeing it for zoxide's interactive jump
  eval "$(zoxide init zsh)"
fi

if (( $+commands[fzf] )); then
  eval "$(fzf --zsh)" 2>/dev/null
fi

# NVM (bash_completion needs compinit/bashcompinit, already run above; loaded
# here, with the other post-compinit integrations, so syntax-highlighting
# below stays the last plugin and Starship the final line).
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"  # This loads nvm
[ -s "$NVM_DIR/bash_completion" ] && \. "$NVM_DIR/bash_completion"  # This loads nvm bash_completion

# Completion matching and colors.
zstyle ':completion:*' matcher-list 'm:{a-z}={A-Za-z}'
zstyle ':completion:*' menu no
zstyle ':completion:*' list-colors ${(s.:.)LS_COLORS}
zstyle ':fzf-tab:complete:cd:*' fzf-preview 'ls --color $realpath'
zstyle ':fzf-tab:complete:__zoxide_z:*' fzf-preview 'ls --color $realpath'

# fzf-tab must load before plugins that wrap completion widgets.
zinit light Aloxaf/fzf-tab

# Fish-like autosuggestions (ghost text; vars set before loading), then
# syntax-highlighting — the last plugin loaded (its docs: source at the very
# end of .zshrc, after all zle -N widgets, compinit and buffer-modifying hooks).
ZSH_AUTOSUGGEST_STRATEGY=('history' 'completion')
ZSH_AUTOSUGGEST_HIGHLIGHT_STYLE='fg=8'
zinit light zsh-users/zsh-autosuggestions

zinit light zsh-users/zsh-syntax-highlighting

# Prompt: Starship (config: ~/.config/starship.toml). Its docs put the init at
# the very end of .zshrc; after vi-mode (above) so it sees the final keymaps.
eval "$(starship init zsh)"
