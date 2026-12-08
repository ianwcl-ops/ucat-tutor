// Student profiles. "chloe" is the real student; "dad" is a parent's test account.
// Each has its own PIN, levels, sessions and mistakes. The parent dashboard shows Chloe only.
export const STUDENTS = ["chloe", "dad"];
export const studentName = (env, id) => (id === "dad" ? "Dad" : env.STUDENT_NAME || "Chloe");
export const pinKey = (id) => (id === "chloe" ? "pin_hash" : `pin_hash:${id}`);
export const pinVersionKey = (id) => (id === "chloe" ? "pin_version" : `pin_version:${id}`);
