#!/usr/bin/env bash
# Linux integration check: real rsync sender and receiver, isolated mock SSH/site.
set -euo pipefail
export LC_ALL=C
repo=$(cd "$(dirname "$0")/.." && pwd)
scratch=$(mktemp -d /tmp/chim-ecs-test-XXXXXXXX)
trap 'rm -rf -- "$scratch"' EXIT
site=$scratch/site
export helper=$scratch/receive
sed "s|/var/www/chim|$site|g" "$repo/scripts/ecs-release.sh" > "$helper"
cat > "$scratch/transport" <<'EOF'
#!/usr/bin/env bash
set -eu
[[ $1 == fixture ]]
shift
export SSH_ORIGINAL_COMMAND="$*"
exec bash "$helper"
EOF
chmod 700 "$scratch/transport"
previous=20261215000000-local
release=20261216000000-ci-1-1
old=$site/releases/$previous
next=$site/incoming/$release
src=$scratch/out
mkdir -p "$site/incoming" "$old" "$src"
ln -s "releases/$previous" "$site/current"
for file in index.html about/index.html works/index.html admin/index.html legacy/index.html site-next/index.html 404.html robots.txt sitemap.xml; do
    mkdir -p "$old/$(dirname "$file")"
    printf 'unchanged\n' > "$old/$file"
done
# An unchanged heavy file has a different mtime. A changed file has both the
# same size and mtime. Neither timestamps nor file sizes suffice to compare.
head -c 1048576 /dev/zero > "$old/unchanged file.webp"
cp -a "$old/." "$src/"
touch -t 202001010000 "$src/unchanged file.webp"
printf 'old\n' > "$old/index.html"
printf 'new\n' > "$src/index.html"
touch -r "$old/index.html" "$src/index.html"
printf 'retired\n' > "$old/retired.html"
printf 'added\n' > "$src/new.html"
manifest() {
    (cd "$1" && find . -type f ! -name .release-checksums -print0 | sort -z | xargs -0 sha256sum) > "$1/.release-checksums"
}
manifest "$old"
manifest "$src"
rsync -rtc --stats -e "$scratch/transport" "$src/" "fixture:$next/" > "$scratch/stats"
cat "$scratch/stats"
# Only the new/changed files and the manifest should contribute literal data.
literal=$(awk '/^Literal data:/ {gsub(/,/, "", $3); print $3}' "$scratch/stats")
[[ -n $literal && $literal -lt 4096 ]]
diff -qr "$src" "$next"
[[ ! "$old/unchanged file.webp" -ef "$next/unchanged file.webp" ]]
[[ ! -e "$next/retired.html" ]]
printf 'incomplete\n' > "$next/index.html"
if SSH_ORIGINAL_COMMAND="activate $release" bash "$helper" > "$scratch/invalid" 2>&1; then exit 1; fi
[[ $(readlink "$site/current") == "releases/$previous" ]]
cp "$src/index.html" "$next/index.html"
SSH_ORIGINAL_COMMAND="activate $release" bash "$helper"
[[ $(readlink "$site/current") == "releases/$release" ]]
(cd "$old" && sha256sum --check --quiet .release-checksums)
bash "$helper" rollback "$previous"
[[ $(readlink "$site/current") == "releases/$previous" ]]
echo 'Verified reuse, changed/new/removed files, independent copies, failed validation, activation and rollback.'
