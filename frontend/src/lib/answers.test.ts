import { describe, expect, it } from "vitest";
import { availabilityLevel } from "./answers";

describe("availabilityLevel", () => {
    it("gives each count of a group of five its own colour", () => {
        expect([0, 1, 2, 3, 4, 5].map((available) => availabilityLevel(available, 5))).toEqual([null, 1, 2, 3, 4, 5]);
    });

    it("follows the share of the group, whatever its size", () => {
        expect([1, 2].map((available) => availabilityLevel(available, 2))).toEqual([3, 5]);
        expect([1, 2, 3, 4].map((available) => availabilityLevel(available, 4))).toEqual([2, 3, 4, 5]);
        expect([1, 6, 12, 18, 30].map((available) => availabilityLevel(available, 30))).toEqual([1, 1, 2, 3, 5]);
        expect(availabilityLevel(1, 0)).toBeNull();
    });
});
