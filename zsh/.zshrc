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

autoload -Uz compinit
compinit

# ^X^E edits the current command line in $EDITOR (nvim, set below); in
# vicmd plain `v` does too, matching bash vi-command (visual mode: use V).
autoload -Uz edit-command-line
zle -N edit-command-line
bindkey -M emacs '^X^E' edit-command-line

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
zinit light zsh-users/zsh-autosuggestions
zinit light zsh-users/zsh-syntax-highlighting

eval "$(starship init zsh)"
