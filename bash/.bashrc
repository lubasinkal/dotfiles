# History
HISTSIZE=50000
HISTFILESIZE=50000
HISTFILE="$HOME/.bash_history"
HISTCONTROL=ignoreboth:erasedups
HISTIGNORE='&:bg:fg:c:clear:history:exit:q:pwd:* --help'
shopt -s histappend checkwinsize cmdhist autocd

# Prompt
if command -v starship >/dev/null; then
  eval "$(starship init bash)"
else
  PS1='[\u@\h \W]\$ '
fi

# Editing & completion
set -o vi
bind 'set bell-style none'
bind 'set completion-ignore-case on'
bind 'set show-all-if-ambiguous on'
bind 'set colored-stats on'
bind -m vi-insert '"\C-x\C-e":edit-and-execute-command'

if command -v nvim >/dev/null; then
  export EDITOR=nvim VISUAL=nvim
  alias v='nvim'
fi

# PATH & core aliases
for p in "$HOME/.local/bin" "$HOME/.bun/bin" "$HOME/go/bin"; do
  case ":$PATH:" in *":$p:"*) ;; *) PATH="$p:$PATH" ;; esac
done
export PATH

alias ls='ls --color=auto'
alias grep='grep --color=auto'
alias c='clear'
alias reload='exec "$BASH"'

# Tools
if command -v yazi >/dev/null; then
  y() {
    local tmp cwd
    tmp="$(mktemp -t yazi-cwd.XXXXXX)"
    yazi "$@" --cwd-file="$tmp"
    if cwd="$(command cat -- "$tmp")" && [[ -n "$cwd" && "$cwd" != "$PWD" ]]; then
      builtin cd -- "$cwd"
    fi
    command rm -f -- "$tmp"
  }
fi
command -v zoxide >/dev/null && eval "$(zoxide init bash)"
command -v fzf >/dev/null && eval "$(fzf --bash)" 2>/dev/null

# Secrets & optional Git Bash / tool shims
[[ -r "$HOME/.config/secrets.env" ]] && . "$HOME/.config/secrets.env"
[[ -r "$HOME/dotfiles/bash/bash_extra.sh" ]] && . "$HOME/dotfiles/bash/bash_extra.sh"
