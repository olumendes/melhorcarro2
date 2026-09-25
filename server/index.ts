import express from "express";
import cors from "cors";
import { handleDemo } from "./routes/demo";
import { handleScraping, handleScrapingStop } from "./routes/scraping";
import { handleImageProxy } from "./routes/image-proxy";

export function createServer() {
  const app = express();

  // CORS configuration - allow all origins (required for Cloudflare Tunnel)
  app.use(cors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: false,
  }));

  // Middleware
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Handle OPTIONS requests explicitly
  app.options("*", cors());

  // Health check endpoint
  app.get("/api/ping", (_req, res) => {
    res.json({
      message: "Hello from Express server v2!",
      timestamp: new Date().toISOString(),
      python_available: true,
    });
  });

  // Test CORS headers are working
  app.options("/api/scraping", cors());

  // Example API routes
  app.get("/api/demo", handleDemo);
  app.get("/api/image-proxy", handleImageProxy);
  app.post("/api/scraping", handleScraping);
  app.post("/api/scraping/stop", handleScrapingStop);

  return app;
}
