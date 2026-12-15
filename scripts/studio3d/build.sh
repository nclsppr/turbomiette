#!/usr/bin/env bash
# Run from a checkout with the offline tools documented in docs/ATELIER-3D.md.
set -euo pipefail
cd "$(dirname "$0")/../.."
export TM_STUDIO_BUILD="${TM_STUDIO_BUILD:-$PWD/.build/studio3d}"
mkdir -p "$TM_STUDIO_BUILD"
export BLENDER_USER_CONFIG="$TM_STUDIO_BUILD/config"
export PYTHONDONTWRITEBYTECODE=1 TZ=UTC
command -v gltfpack >/dev/null
node -e "require('sharp'); require('gltf-validator')"
python3 -c 'from pxr import UsdValidation'

blender_job() {
    local source="$1"
    shift
    blender -b --factory-startup --threads 2 --python-exit-code 1 -P "scripts/studio3d/$source.py" -- "$@"
}
blender_job test_contacts
blender_job test_breakfast
for source in drivers van pampy fir pond skates parcels plush nursery picnic pinecone sandbox garage bakery breakfast_details bedroom_details garage_details kitchen_furniture bicycle rails \
              kitchen_walls bedroom_walls workshop_walls park_edge forest_edge winter_edge \
              park_grove forest_grove winter_cottage; do
    blender_job "$source"
done
node scripts/studio3d/snow.mjs
node scripts/studio3d/terrain.mjs
models=(baron bob gigi lola malia papi prune rita croissant tartine plush nursery garage sandbox picnic pinecone fir skates pond ribbon square
        breakfast-details bedroom-details garage-details kitchen-furniture bicycle rails
        kitchen-walls bedroom-walls workshop-walls park-edge forest-edge winter-edge park-grove forest-grove winter-cottage)
for id in "${models[@]}"; do
    blender_job extract "$TM_STUDIO_BUILD" "$id"
    python3 scripts/studio3d/package.py "$TM_STUDIO_BUILD" "$id"
done
node scripts/studio3d/gate-approach.mjs
node scripts/studio3d/rescue.mjs
# Only publish after every asset has validated on both export paths.
mkdir -p web/public/studio Resources/Studio
for id in "${models[@]}"; do
    cp "$TM_STUDIO_BUILD/$id.glb" web/public/studio/
    cp "$TM_STUDIO_BUILD/$id.usdz" Resources/Studio/
done
for image in "$TM_STUDIO_BUILD"/snow/*.{jpg,png} "$TM_STUDIO_BUILD"/gates/GateApproach-{1,2,3,4}.png \
             "$TM_STUDIO_BUILD"/rescue/Rescue-{Fall,Return}.png; do
    cp "$image" web/public/studio/
    cp "$image" Resources/Studio/
done
node scripts/studio3d/manifest.mjs
# Bake from the newly installed GLBs, including the static silhouettes on the lids.
node web/scripts/bake-light.mjs
