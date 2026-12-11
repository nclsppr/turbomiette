// Reuse assets within a release. A new Pages release must fetch its matching rules and models.
export function gameAssetURL(path, base = document.baseURI) {
  const url = new URL(path, base);
  const revision = import.meta.env.VITE_GAME_REVISION;
  if (revision && (url.protocol === 'https:' || url.protocol === 'http:') && url.origin === location.origin) {
    url.searchParams.set('v', revision);
  }
  return url.href;
}
