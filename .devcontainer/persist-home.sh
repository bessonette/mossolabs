#!/bin/sh
# Keeps tool state (logins, history) in the project's git-ignored
# .devcontainer/home folder, so it survives a container rebuild.
# Runs on every container start; safe to run by hand.
#
# This is the script Captain Zevo writes for its `claude-code` extra
# (`zevo new --with claude-code`). `zevo add` registers an existing repo
# without writing anything into it, so the template ships the script itself.
set -eu

state="$(cd "$(dirname "$0")" && pwd)/home"
mkdir -p "$state"
chmod 700 "$state"

# link_dir NAME: make ~/.NAME a link to the folder kept in the project.
link_dir() {
    target="$state/$1"
    link="$HOME/.$1"
    mkdir -p "$target"
    if [ "$(readlink "$link" 2>/dev/null || true)" != "$target" ]; then
        if [ -e "$link" ] || [ -L "$link" ]; then
            # A fresh container may already have one. Keep anything the
            # project copy lacks, then set the original aside.
            if [ -d "$link" ]; then cp -an "$link/." "$target/"; fi
            mv "$link" "$link.before-link.$(date +%s)"
        fi
        ln -s "$target" "$link"
    fi
}

# keep_file NAME: for a file its tool rewrites in place, which therefore
# cannot be a link. Restore it after a rebuild, otherwise refresh the copy.
keep_file() {
    file="$HOME/$1"
    copy="$state/$(printf '%s' "$1" | sed 's/^\.//')"
    if [ ! -e "$file" ] && [ -e "$copy" ]; then
        cp -p "$copy" "$file"
    elif [ -e "$file" ]; then
        cp -p "$file" "$copy"
    fi
}

# Claude Code: ~/.claude (credentials, history, settings) and ~/.claude.json.
link_dir claude
keep_file .claude.json
