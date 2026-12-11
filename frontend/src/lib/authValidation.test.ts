import { describe, expect, it } from "vitest";
import { passwordChecks, validateAuth } from "./authValidation";

describe("validateAuth", () => {
  it("explains what is wrong instead of blocking silently", () => {
    expect(validateAuth("", "", true)).toEqual({ email: "Enter your email address.", password: "Choose a password." });
    expect(validateAuth("abc", "x", false).email).toMatch(/doesn’t look like an email/);
    expect(validateAuth("me@site.com", "12345678", true).password).toBe("Password needs to be: not only numbers.");
    expect(validateAuth("me@site.com", "short", false)).toEqual({}); // login doesn't judge old passwords
  });
  it("flags passwords built from the email name", () => {
    expect(passwordChecks("adilshabab99", "adilshabab@x.com").find((c) => !c.ok)?.label).toBe("Not based on your email");
  });
});
