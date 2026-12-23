import {
  hashParentalPin,
  isAdultChannelText,
  isValidParentalPin,
  verifyParentalPin,
} from "@/services/bhavinParentalPin";

describe("bhavin parental PIN", () => {
  it("accepts only 4 to 6 digit PINs", () => {
    expect(isValidParentalPin("1234")).toBe(true);
    expect(isValidParentalPin(" 123456 ")).toBe(true);
    expect(isValidParentalPin("123")).toBe(false);
    expect(isValidParentalPin("1234567")).toBe(false);
    expect(isValidParentalPin("12a4")).toBe(false);
    expect(isValidParentalPin("")).toBe(false);
  });

  it("hashes without storing the PIN and verifies it", () => {
    const hash = hashParentalPin("2468");
    expect(hash).not.toContain("2468");
    expect(hashParentalPin("2468")).toBe(hash);
    expect(verifyParentalPin("2468", hash)).toBe(true);
    expect(verifyParentalPin("2469", hash)).toBe(false);
    expect(verifyParentalPin("2468", "")).toBe(false);
    expect(verifyParentalPin("", hash)).toBe(false);
  });

  it("detects adult channel names and groups", () => {
    expect(isAdultChannelText("Adult 18+ Movies")).toBe(true);
    expect(isAdultChannelText("XXX Live")).toBe(true);
    expect(isAdultChannelText("Star Plus HD")).toBe(false);
    expect(isAdultChannelText("")).toBe(false);
  });
});
