import { expect } from "chai";
import { makeId } from "./utils";

describe("makeId", () => {
  it("makes ids that sort in creation order, the way the server stores object keys", () => {
    const ids = Array.from({ length: 50 }, () => makeId("var"));
    expect(new Set(ids).size).to.equal(ids.length);
    // Postgres jsonb orders keys by length, then by text.
    const jsonbOrder = [...ids].sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
    expect(jsonbOrder).to.deep.equal(ids);
  });

  it("makes ids that sort after the older 8-character ids", () => {
    const id = makeId("var");
    expect(id.length).to.be.greaterThan("var:9dc624c9".length);
  });
});
