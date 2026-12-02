#!/bin/bash
# Start / stop the local dev stack in the background.
#
#   npm start                  api + queue + web
#   npm start -- storybook     just that service (any of: api queue web storybook)
#   npm stop                   stop everything this script started
#   npm run restart            stop + start
#   npm run status             what's running, and where
#   npm run logs [-- api]      tail the logs (all, or one service)
#
# Each service runs in its own session (setsid) so stop can kill the whole
# process group -- php artisan serve forks PHP_CLI_SERVER_WORKERS children and
# npm/vite spawn their own. PIDs and logs live in .stack/ (gitignored).
#
# Servers bind 0.0.0.0, not 127.0.0.1: Captain Zevo's Traefik reaches the
# container over a Docker network, so a loopback-only server is unreachable at
# its https://*.mossolabs.localhost address (see .devcontainer/devcontainer.json).
set -uo pipefail
cd "$(dirname "$0")/.."
ROOT=$PWD
STATE=$ROOT/.stack
mkdir -p "$STATE/logs"

DEFAULT_SERVICES=(api queue web)
ALL_SERVICES=(api queue web storybook)

dir_of()  { case $1 in api|queue) echo server ;; web|storybook) echo client ;; esac; }
port_of() { case $1 in api) echo 8000 ;; web) echo 5173 ;; storybook) echo 6006 ;; *) echo "" ;; esac; }
url_of()  {
  case $1 in
    api)       echo "http://127.0.0.1:8000  https://api.mossolabs.localhost" ;;
    web)       echo "http://127.0.0.1:5173  https://mossolabs.localhost" ;;
    storybook) echo "http://127.0.0.1:6006  https://storybook.mossolabs.localhost" ;;
  esac
}
cmd_of() {
  case $1 in
    api)       echo "php artisan serve --no-reload --host=0.0.0.0 --port=8000" ;;
    queue)     echo "php artisan queue:listen --tries=1" ;;
    web)       echo "npx vite --host 0.0.0.0 --port 5173 --strictPort" ;;
    storybook) echo "npm run storybook -- --no-open --host 0.0.0.0" ;;
  esac
}

pidfile() { echo "$STATE/$1.pid"; }
logfile() { echo "$STATE/logs/$1.log"; }

running() {   # running <svc> -> 0 if its process group is alive
  local f; f=$(pidfile "$1")
  [ -f "$f" ] && kill -0 -- "-$(cat "$f")" 2>/dev/null
}
listening() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

valid() { local s; for s in "${ALL_SERVICES[@]}"; do [ "$s" = "$1" ] && return 0; done; return 1; }
pick() {      # pick [svc...] -> validated list, or the default set
  if [ $# -eq 0 ]; then echo "${DEFAULT_SERVICES[@]}"; return; fi
  local s; for s in "$@"; do
    valid "$s" || { echo "unknown service: $s (one of: ${ALL_SERVICES[*]})" >&2; exit 2; }
  done
  echo "$@"
}

start_one() {
  local svc=$1 port; port=$(port_of "$svc")
  if running "$svc"; then printf '%-10s already running (pid %s)\n' "$svc" "$(cat "$(pidfile "$svc")")"; return 0; fi
  if [ -n "$port" ] && listening "$port"; then
    printf '%-10s port %s is already taken by something else -- skipped\n' "$svc" "$port" >&2; return 1
  fi
  local log; log=$(logfile "$svc")
  printf '\n=== %s  %s ===\n' "$(date '+%F %T')" "$(cmd_of "$svc")" >>"$log"
  # `&` from a script makes a non-leader child, so setsid runs in-process and
  # $! is the new session/process-group id.
  (cd "$ROOT/$(dir_of "$svc")" && exec setsid bash -c "exec $(cmd_of "$svc")") >>"$log" 2>&1 </dev/null &
  echo $! >"$(pidfile "$svc")"
}

wait_ready() {
  local svc=$1 port; port=$(port_of "$svc")
  local i; for i in $(seq 1 60); do
    running "$svc" || { printf '%-10s exited -- last lines of %s:\n' "$svc" "$(logfile "$svc")" >&2; tail -n 15 "$(logfile "$svc")" >&2; rm -f "$(pidfile "$svc")"; return 1; }
    if [ -z "$port" ] || listening "$port"; then
      printf '%-10s up   %s\n' "$svc" "$(url_of "$svc")"; return 0
    fi
    sleep 0.5
  done
  printf '%-10s still starting after 30s -- npm run logs -- %s\n' "$svc" "$svc" >&2
}

stop_one() {
  local svc=$1 f; f=$(pidfile "$svc")
  if ! running "$svc"; then rm -f "$f"; return 0; fi
  local pgid; pgid=$(cat "$f")
  kill -TERM -- "-$pgid" 2>/dev/null
  local i; for i in $(seq 1 20); do kill -0 -- "-$pgid" 2>/dev/null || break; sleep 0.25; done
  kill -KILL -- "-$pgid" 2>/dev/null
  rm -f "$f"
  printf '%-10s stopped\n' "$svc"
}

status() {
  local svc port
  for svc in "${ALL_SERVICES[@]}"; do
    port=$(port_of "$svc")
    if running "$svc"; then
      printf '%-10s running (pid %s)  %s\n' "$svc" "$(cat "$(pidfile "$svc")")" "$(url_of "$svc")"
    elif [ -n "$port" ] && listening "$port"; then
      printf '%-10s port %s in use, not started by this script\n' "$svc" "$port"
    else
      printf '%-10s stopped\n' "$svc"
    fi
  done
}

action=${1:-help}; shift || true
case $action in
  start)
    read -ra svcs <<<"$(pick "$@")"
    for s in "${svcs[@]}"; do start_one "$s"; done
    rc=0; for s in "${svcs[@]}"; do [ -f "$(pidfile "$s")" ] && { wait_ready "$s" || rc=1; }; done
    echo "logs: npm run logs   stop: npm stop"
    exit $rc ;;
  stop)
    if [ $# -eq 0 ]; then svcs=("${ALL_SERVICES[@]}"); else read -ra svcs <<<"$(pick "$@")"; fi
    for s in "${svcs[@]}"; do stop_one "$s"; done ;;
  restart)
    "$0" stop "$@"; exec "$0" start "$@" ;;
  status)
    status ;;
  logs)
    if [ $# -eq 0 ]; then files=("$STATE"/logs/*.log); else files=(); for s in "$@"; do valid "$s" && files+=("$(logfile "$s")"); done; fi
    exec tail -n 40 -F "${files[@]}" ;;
  *)
    sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
