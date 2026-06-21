import { describe, expect, it } from "vitest";
import { getNodeMajor, isSupportedNodeVersion } from "../../src/node-version.js";

describe("node version gate", () => {
  it("accepts Node >=20", () => {
    expect(isSupportedNodeVersion("20.0.0")).toBe(true);
    expect(isSupportedNodeVersion("22.14.0")).toBe(true);
  });

  it("rejects Node <20 or unparsable versions", () => {
    expect(isSupportedNodeVersion("18.20.0")).toBe(false);
    expect(getNodeMajor("not-a-version")).toBeUndefined();
  });
});
