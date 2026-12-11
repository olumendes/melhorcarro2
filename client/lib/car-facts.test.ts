import { describe, expect, it } from "vitest";
import { inferFromName, withBlankFirst } from "./car-facts";

describe("filter option lists", () => {
  it("keeps a blank all-option first even when empty values were stripped", () => {
    expect(withBlankFirst(["", "Branco", "Preto", "Branco", ""])).toEqual(["", "Branco", "Preto"]);
  });

  it("reads fuel, gearbox and engine from a Webmotors title", () => {
    expect(inferFromName("HYUNDAI HB20 1.0 12V FLEX VISION MANUAL")).toEqual({
      combustivel: "Flex",
      transmissao: "Manual",
      motor: "1.0",
    });
  });
});
