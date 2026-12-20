import { defineConfig } from "vite";
const proxy = {
  "/api": {
    ws: true,
    target: process.env.TEST_API
      ? "http://127.0.0.1:8045"
      : "http://127.0.0.1:8043",
  },
};
export default defineConfig({
  server: { proxy, port: 5173, strictPort: true },
  preview: { proxy },
});
