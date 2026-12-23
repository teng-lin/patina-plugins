#!/usr/bin/env bash
# Installs the official NSH 0.9.0 command line on Linux (x86_64 or arm64), checked against a pinned hash.
#
#   install-nsh.sh [folder]
#
# The default folder is $RUNNER_TEMP/nsh-0.9.0, or ~/.cache/nsh-0.9.0 outside GitHub Actions.
# Running it again reuses a good copy. In GitHub Actions it adds nsh to PATH and sets NSH_CLI.
# NSH_ARCHIVE=/path/to/nsh-linux-x86_64.tar.gz installs a file you already have, with the same check.
set -euo pipefail

version=0.9.0
commit=24aaed6 # longbridge/nsh tag v0.9.0
fail() { echo "install-nsh: $*" >&2; exit 1; }

[ "$(uname -s)" = Linux ] || fail "Linux only"
case "$(uname -m)" in
    x86_64 | amd64)
        arch=x86_64
        archive_sha=d6fd87bed647299bafbe81da9b1f5d65a035e4c8af420a237c285cbd632cd200
        cli_sha=88bbdf3b92e4a216c1b4ceb1a965e76c1e6eefd1fe20f56a1b0df4c632df53bf ;;
    aarch64 | arm64)
        arch=arm64
        archive_sha=5b9b3d87e7d710413bea63b3a50f16906da379d2f5180a9031a9e422ae5445a0
        cli_sha=c97a4d612ec2c2262b98bd43c324cd40d400c8501ad76c74593536ea5f702e4e ;;
    *) fail "no prebuilt NSH for $(uname -m)" ;;
esac
[ $# -le 1 ] || fail "usage: install-nsh.sh [folder]"
dest=${1:-${RUNNER_TEMP:-$HOME/.cache}/nsh-$version}
case "$dest" in /*) ;; *) dest=$PWD/$dest ;; esac
name=nsh-linux-$arch.tar.gz
url=https://github.com/longbridge/nsh/releases/download/v$version/$name

runs() {
    local got
    got=$("$1" --version) || fail "nsh can't run here. Use Ubuntu 24.04, where this is tested."
    [ "$got" = "nsh $version ($commit)" ] || fail "expected nsh $version ($commit), got $got"
}
matches() { [ -f "$2" ] && echo "$1  $2" | sha256sum --check --status; }

if matches "$cli_sha" "$dest/bin/nsh"; then
    runs "$dest/bin/nsh"
    echo "NSH $version is already in $dest"
else
    [ ! -e "$dest" ] || [ -z "$(ls -A "$dest")" ] || fail "$dest exists but doesn't hold NSH $version. Remove it or choose another folder."
    mkdir -p "$(dirname "$dest")"
    work=$(mktemp -d "$(dirname "$dest")/.nsh-install.XXXXXXXX")
    trap 'rm -rf "$work"' EXIT
    archive=${NSH_ARCHIVE:-$work/$name}
    if [ -z "${NSH_ARCHIVE:-}" ]; then
        echo "Downloading $url"
        curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \
            --retry 4 --retry-all-errors --connect-timeout 20 --max-time 300 --output "$archive" "$url"
    fi
    matches "$archive_sha" "$archive" || fail "$archive doesn't have the pinned SHA-256. Nothing was installed."
    # The command line alone is enough to build and test a layout. The app runtimes stay out.
    tar -xzf "$archive" -C "$work" --no-same-owner nsh/bin/nsh
    matches "$cli_sha" "$work/nsh/bin/nsh" || fail "the archive holds an unexpected nsh"
    runs "$work/nsh/bin/nsh"
    [ ! -d "$dest" ] || rmdir "$dest"
    mv "$work/nsh" "$dest"
    echo "Installed NSH $version: $dest/bin/nsh"
fi
if [ -n "${GITHUB_PATH:-}" ]; then echo "$dest/bin" >> "$GITHUB_PATH"; fi
if [ -n "${GITHUB_ENV:-}" ]; then echo "NSH_CLI=$dest/bin/nsh" >> "$GITHUB_ENV"; fi
