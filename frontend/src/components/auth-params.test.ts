import { expect } from "chai";
import { friendlyErrorMessage } from "./auth-params";

const SERVER_TROUBLE = "Something went wrong on Codako's end. Please try again in a minute.";

function requestError(message: string, statusCode: number, hasServerMessage: boolean) {
  return Object.assign(new Error(message), { statusCode, hasServerMessage });
}

describe("friendlyErrorMessage", () => {
  it("shows the server's own message", () => {
    expect(friendlyErrorMessage(requestError("That username is taken.", 400, true))).to.equal(
      "That username is taken.",
    );
    expect(friendlyErrorMessage(requestError("Out of disk.", 500, true))).to.equal("Out of disk.");
  });

  it("explains a server error that came without a message", () => {
    expect(friendlyErrorMessage(requestError("Bad Gateway", 502, false))).to.equal(SERVER_TROUBLE);
    expect(friendlyErrorMessage(requestError("Request failed (503)", 503, false))).to.equal(
      SERVER_TROUBLE,
    );
  });

  it("explains a reply that wasn't JSON", () => {
    expect(friendlyErrorMessage(new SyntaxError("Unexpected token <"))).to.equal(SERVER_TROUBLE);
  });

  it("explains a request that never reached the server", () => {
    expect(friendlyErrorMessage(new TypeError("Failed to fetch"))).to.match(/couldn't reach/);
  });
});
