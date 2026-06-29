import { describe, it, expect } from "vitest";
import { parseJson } from "./ai";

describe("parseJson", () => {
  it("parses plain JSON", () => {
    expect(parseJson<{ a: number }>('{"a":1}')).toEqual({ a: 1 });
  });
  it("strips code fences", () => {
    expect(parseJson('```json\n{"a":2}\n```')).toEqual({ a: 2 });
  });
  it("extracts JSON embedded in prose", () => {
    expect(parseJson('Here you go: {"a":3} done')).toEqual({ a: 3 });
  });
  it("throws on garbage", () => {
    expect(() => parseJson("no json here")).toThrow();
  });
});
