import fs from "fs";
import path from "path";

const outDir = path.resolve("dist/spa");
fs.mkdirSync(outDir, { recursive: true });
fs.copyFileSync(path.resolve("worker/index.js"), path.join(outDir, "_worker.js"));
fs.writeFileSync(
  path.join(outDir, "_routes.json"),
  JSON.stringify({ version: 1, include: ["/api/*"], exclude: [] }, null, 2) + "\n",
);
fs.writeFileSync(
  path.join(outDir, "_redirects"),
  "/index.html /index.html 200\n/* /index.html 200\n",
);
console.log("Pages output ready in dist/spa");
