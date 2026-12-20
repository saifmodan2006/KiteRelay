import base from "./playwright.config";
export default { ...base, testMatch: "command.spec.ts", timeout: 210000 };
