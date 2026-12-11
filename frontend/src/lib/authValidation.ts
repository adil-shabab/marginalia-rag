export type AuthErrors = { email?: string; password?: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** The same rules the server applies (Django password validators), checked early so people aren't surprised. */
export function passwordChecks(password: string, email: string) {
  const local = email.split("@")[0]?.toLowerCase() ?? "";
  return [
    { ok: password.length >= 8, label: "At least 8 characters" },
    { ok: password.length > 0 && !/^\d+$/.test(password), label: "Not only numbers" },
    { ok: password.length > 0 && !(local.length >= 3 && password.toLowerCase().includes(local)), label: "Not based on your email" },
  ];
}

export function validateAuth(email: string, password: string, signup: boolean): AuthErrors {
  const errors: AuthErrors = {};
  if (!email.trim()) errors.email = "Enter your email address.";
  else if (!EMAIL.test(email.trim())) errors.email = "That doesn’t look like an email address – check for typos (e.g. name@company.com).";
  if (!password) errors.password = signup ? "Choose a password." : "Enter your password.";
  else if (signup) {
    const failed = passwordChecks(password, email).find((c) => !c.ok);
    if (failed) errors.password = `Password needs to be: ${failed.label.toLowerCase()}.`;
  }
  return errors;
}
