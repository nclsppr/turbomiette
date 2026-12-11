#!/bin/bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
state_dir="$root/.build/keep-awake"
pid_file="$state_dir/caffeinate.pid"
mkdir -p "$state_dir"

running_pid() {
    local pid command
    [[ -f "$pid_file" ]] || return 1
    read -r pid < "$pid_file"
    [[ "$pid" =~ ^[0-9]+$ ]] || return 1
    command="$(/bin/ps -p "$pid" -o command= 2>/dev/null)" || return 1
    [[ "$command" == /usr/bin/caffeinate\ -d\ -i\ -u\ -t\ * ]] || return 1
    printf '%s\n' "$pid"
}

case "${1:-start}" in
    start)
        if pid="$(running_pid)"; then
            printf 'Maintien éveillé déjà actif (PID %s).\n' "$pid"
            exit 0
        fi
        hours="${2:-4}"
        if [[ ! "$hours" =~ ^([1-9]|1[0-9]|2[0-4])$ ]]; then
            echo 'Durée attendue : 1 à 24 heures.' >&2
            exit 2
        fi
        seconds=$((hours * 3600))
        /usr/bin/nohup /usr/bin/caffeinate -d -i -u -t "$seconds" \
            > "$state_dir/caffeinate.log" 2>&1 < /dev/null &
        printf '%s\n' "$!" > "$pid_file"
        printf 'Mac et écran maintenus éveillés pendant %s heures (PID %s).\n' "$hours" "$!"
        ;;
    status)
        if pid="$(running_pid)"; then
            printf 'Maintien éveillé actif (PID %s).\n' "$pid"
            /bin/ps -p "$pid" -o etime=,command=
        else
            echo 'Maintien éveillé inactif.'
        fi
        ;;
    stop)
        if pid="$(running_pid)"; then
            kill -TERM "$pid"
        fi
        rm -f "$pid_file"
        echo 'Maintien éveillé arrêté.'
        ;;
    *)
        echo 'Usage : scripts/keep-mac-awake.sh [start [heures]|status|stop]' >&2
        exit 2
        ;;
esac
