import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFile} from "node:fs/promises";
import {gzipSync} from "node:zlib";

test("three public dossier formats return the same rows", async () => {
  const source = await readFile(new URL("../detail-loader.js", import.meta.url), "utf8");
  const body = '{"items":[{"name":"Vật tư y tế"}]}';
  for (const mode of ["packed", "decoded", "checkout"]) {
    const window = {};
    vm.runInNewContext(source, {window, DecompressionStream, Blob, Response, Uint8Array,
      fetch: async url => !url.endsWith(".gz") ? new Response(body) :
        mode === "checkout" ? new Response(null, {status:404}) :
        new Response(mode === "packed" ? gzipSync(body) : body)});
    assert.deepEqual(await window.loadTenderDossier("./data/details/example.json"), JSON.parse(body));
  }
});
