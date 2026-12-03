import { expect } from "chai";
import { SOUND_LIBRARY } from "./sound-library";

describe("SOUND_LIBRARY", () => {
  it("points every sound at a file in public/sound-library", async () => {
    // The app's tsconfig leaves out Node's types, so load fs untyped.
    const fsModule = "node:fs";
    const { existsSync } = (await import(fsModule)) as { existsSync: (p: URL) => boolean };
    for (const sound of SOUND_LIBRARY) {
      expect(sound.url).to.match(/^\/sound-library\/[a-z0-9-]+\.mp3$/);
      const file = new URL(`../../../public${sound.url}`, import.meta.url);
      expect(existsSync(file), sound.url).to.equal(true);
    }
  });

  it("has no duplicate urls or labels", () => {
    const urls = SOUND_LIBRARY.map((s) => s.url);
    const labels = SOUND_LIBRARY.map((s) => s.label);
    expect(new Set(urls).size).to.equal(urls.length);
    expect(new Set(labels).size).to.equal(labels.length);
  });
});
