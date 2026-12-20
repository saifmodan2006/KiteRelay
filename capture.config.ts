import base from "./playwright.config";
export default { ...base, testMatch: "capture.spec.ts", timeout: 190000 };
