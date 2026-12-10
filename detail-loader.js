// Pages packages each public dossier losslessly. Unbuilt checkouts keep JSON.
window.loadTenderDossier = async function (url) {
  if (typeof DecompressionStream === "function") {
    const packed = await fetch(url + ".gz");
    if (packed.ok) {
      const bytes = new Uint8Array(await packed.arrayBuffer());
      // Some servers transparently decompress .gz responses.
      if (bytes[0] === 31 && bytes[1] === 139) {
        return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
      }
      return new Response(bytes).json();
    }
  }
  let response = await fetch(url);
  // Older browsers lack DecompressionStream; use the matching public source
  // revision only for the built-in detail endpoint, never for a custom URL.
  if (!response.ok && /^\.\/data\/details\/[A-Za-z0-9_-]+\.json$/.test(url)) {
    response = await fetch("https://raw.githubusercontent.com/bombeodeptrai/thau-y-te-gia-lai/__PAGES_REVISION__/" + url.slice(2));
  }
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response.json();
};
