# History.
HISTSIZE=50000
HISTFILESIZE=50000
HISTFILE="$HOME/.bash_history"
HISTCONTROL=ignoreboth:erasedups
HISTIGNORE='&:bg:fg:c:clear:history:exit:q:pwd:* --help'
shopt -s histappend checkwinsize cmdhist autocd

# Prompt (starship optional; plain fallback).
if command -v starship >/dev/null; then
  eval "$(starship init bash)"
else
  PS1='[\u@\h \W]\$ '
fi

# List the directory after every cd (bash has no chpwd hook like zsh; compare $PWD each prompt).
_bash_last_pwd=$PWD
_bash_chpwd_ls() { [[ $PWD != "$_bash_last_pwd" ]] && { _bash_last_pwd=$PWD; ls; }; }

# Live shared history (zshrc's share_history): flush ours each prompt, import other sessions'.
PROMPT_COMMAND="_bash_chpwd_ls;history -a; history -n${PROMPT_COMMAND:+;$PROMPT_COMMAND}"

# Keys — vi mode, silent bell, ^P/^N prefix history search, case-insensitive list-on-tab, coloured list.
set -o vi
bind 'set bell-style none'
bind -m vi-insert  '"\C-p":history-search-backward'
bind -m vi-insert  '"\C-n":history-search-forward'
bind -m vi-command '"\C-p":history-search-backward'
bind -m vi-command '"\C-n":history-search-forward'
bind -m emacs-standard '"\C-p":history-search-backward'
bind -m emacs-standard '"\C-n":history-search-forward'
# ^X^E edits the current line in $EDITOR (emacs-standard has it by default;
# vi-insert/vi-command do not, hence explicit binds for parity with zsh).
bind -m emacs-standard '"\C-x\C-e":edit-and-execute-command'
bind -m vi-insert  '"\C-x\C-e":edit-and-execute-command'
bind -m vi-command '"\C-x\C-e":edit-and-execute-command'
bind 'set completion-ignore-case on'
bind 'set show-all-if-ambiguous on'
bind 'set colored-stats on'

# pi: use the real dotfiles folder, not the ~/.pi link (mkdir fails through it on Windows).
# Node needs a Windows path there, so cygpath -m converts it under Git Bash.
pi_agent_dir="$HOME/dotfiles/pi/.pi/agent"
if command -v cygpath >/dev/null; then pi_agent_dir="$(cygpath -m "$pi_agent_dir")"; fi
export PI_CODING_AGENT_DIR="$pi_agent_dir"
unset pi_agent_dir

# Editor (zshrc parity).
if command -v nvim >/dev/null; then
  export EDITOR=nvim VISUAL=nvim
  alias v='nvim'
fi

_bash_path_prepend() { case ":$PATH:" in *":$1:"*) ;; *) export PATH="$1:$PATH" ;; esac; }
_bash_path_prepend "$HOME/.local/bin"
_bash_path_prepend "$HOME/.bun/bin"
_bash_path_prepend "$HOME/go/bin"

alias ls='ls --color=auto'
alias grep='grep --color=auto'
alias c='clear'
alias reload='exec "$BASH"'   # $BASH, not bare `bash`: on Windows PATH can resolve to the WSL stub
command -v bun >/dev/null && alias bunupdate='(cd ~/.bun/install/global && bun update --latest)'

# Launch Yazi; `q` exits into the directory you were viewing.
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
command -v fzf >/dev/null && eval "$(fzf --bash)" 2>/dev/null   # native widgets (C-t/C-r/M-c) + **<Tab>; needs Alt/Ctrl passthrough from terminal/mux (README: key ownership)

# Local secrets (API keys). Untracked; same file as zsh/.zshenv sources.
[[ -r "$HOME/.config/secrets.env" ]] && . "$HOME/.config/secrets.env"
 
# Hex CLI ships as hex.com, which Git Bash does not resolve from PATH.
if [ -n "$APPDATA" ] && [ -f "$APPDATA/hex/bin/hex.com" ]; then
  hex() { "$APPDATA/hex/bin/hex.com" "$@"; }
fi

