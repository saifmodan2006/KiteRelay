import { defineConfig } from "vite";
const proxy = {
  "/api": {
    ws: true,
    target: process.env.TEST_API
      ? "http://127.0.0.1:8045"
      : "http://127.0.0.1:8043",
  },
};
export default defineConfig(({ mode }) => ({
  plugins:
    mode === "catalyst"
      ? [
          {
            name: "kiterelay-catalyst-demo-entry",
            transformIndexHtml: {
              order: "pre",
              handler: (html) =>
                html.replace("/src/main.tsx", "/src/demo-main.tsx"),
            },
          },
        ]
      : [],
  server: { proxy, port: 5173, strictPort: true },
  preview: { proxy },
}));
