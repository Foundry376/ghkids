import { expect } from "chai";
import { byLastChanged, lastChangedAt } from "./last-changed";

describe("lastChangedAt", () => {
  const savedAt = "2024-01-02T03:04:05.000Z";
  const draftAt = "2024-01-03T00:00:00.000Z";

  it("is the last save when there's no draft", () => {
    expect(lastChangedAt({ updatedAt: savedAt, unsavedDataUpdatedAt: null })).to.equal(savedAt);
    expect(lastChangedAt({ updatedAt: savedAt })).to.equal(savedAt);
  });

  it("is the draft's time when a draft is newer than the last save", () => {
    expect(lastChangedAt({ updatedAt: savedAt, unsavedDataUpdatedAt: draftAt })).to.equal(draftAt);
  });

  it("lists a game with a newer draft first", () => {
    const drafted = { id: 1, updatedAt: savedAt, unsavedDataUpdatedAt: draftAt };
    const saved = { id: 2, updatedAt: "2024-01-02T12:00:00.000Z", unsavedDataUpdatedAt: null };
    expect([saved, drafted].sort(byLastChanged).map((w) => w.id)).to.deep.equal([1, 2]);
  });
});
