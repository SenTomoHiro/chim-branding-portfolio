#!/usr/bin/env bash
set -euo pipefail
umask 022

site=/var/www/chim
action=${1:-}
release=${2:-}
release_pattern='^[0-9]{14}-(local|ci-[0-9]+-[0-9]+)$'

if [[ ${SSH_ORIGINAL_COMMAND+x} ]]; then
    read -r -a request <<< "$SSH_ORIGINAL_COMMAND"
    [[ ${#request[@]} -gt 0 ]] || exit 1
    destination=${request[${#request[@]}-1]:-}
    rsync_flags='^-tre\.iLsfxC[Ivu]*$'
    if [[ "$destination" =~ ^/var/www/chim/incoming/[0-9]{14}-ci-[0-9]+-[0-9]+/$ &&
          ( ( ${#request[@]} == 5 && ${request[0]} == rsync && ${request[1]} == --server &&
              ${request[2]} =~ $rsync_flags && ${request[3]} == . ) ||
            "$SSH_ORIGINAL_COMMAND" == "rsync --server -r -t --dirs . $destination" ) ]]; then
        exec /usr/bin/rsync "${request[@]:1}"
    fi
    if [[ ${#request[@]} != 2 || ! ${request[0]} =~ ^(activate|discard)$ ||
          ! ${request[1]} =~ ^[0-9]{14}-ci-[0-9]+-[0-9]+$ ]]; then
        echo 'This key can only upload and publish ECS releases.' >&2
        exit 1
    fi
    action=${request[0]}
    release=${request[1]}
fi

[[ "$release" =~ $release_pattern ]]
incoming="$site/incoming/$release"
published="$site/releases/$release"
exec 9>"$site/.release.lock"
flock -x 9

switch_current() {
    local next="$site/.current-$release"
    ln -sfn "releases/$release" "$next"
    mv -Tf "$next" "$site/current"
}

case "$action" in
    activate)
        [[ -d "$incoming" && ! -L "$incoming" && ! -e "$published" ]]
        (
            cd "$incoming"
            [[ -z $(find . ! -type d ! -type f -print -quit) ]]
            for page in index.html about/index.html works/index.html admin/index.html legacy/index.html site-next/index.html 404.html robots.txt sitemap.xml; do
                test -s "$page"
            done
            sha256sum --strict --quiet -c .release-checksums
            test "$(find . -type f ! -path './.release-checksums' -printf . | wc -c)" -eq "$(wc -l < .release-checksums)"
        )
        mv -T "$incoming" "$published"
        switch_current
        mapfile -t releases < <(find "$site/releases" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | LC_ALL=C sort -r)
        kept=1
        for old_release in "${releases[@]}"; do
            [[ "$old_release" =~ $release_pattern && "$old_release" != "$release" ]] || continue
            kept=$((kept + 1))
            if (( kept > 5 )); then
                rm -r -- "$site/releases/$old_release" || echo 'Could not prune an old release.' >&2
            fi
        done
        ;;
    rollback)
        test -s "$published/index.html"
        switch_current
        ;;
    discard)
        if [[ -d "$incoming" && ! -L "$incoming" ]]; then
            rm -r -- "$incoming"
        fi
        ;;
    *)
        echo 'Usage: ecs-release {activate|rollback|discard} RELEASE' >&2
        exit 1
        ;;
esac
