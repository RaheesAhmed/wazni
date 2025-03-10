import express from "express";
import cors from "cors";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import stripeRoutes from "./routes/stripe.js";
import subscriptionRoutes from "./routes/subscription.js";
import { analyzeFood } from "./whatsapp/chatbot.js";
import {
  sendWhatsAppMessage,
  sendTemplateMessage,
  sendWelcomeMessage,
  whatsappRouter,
} from "./whatsapp/whatsapp_integration.js";
import * as functions from "firebase-functions";
import {
  initializeWhatsAppWeb,
  initializeSocketIO,
} from "./whatsapp/whatsapp_web_api.js";

// Add these lines to define __dirname equivalent
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Create Express app and HTTP server
const app = express();
const server = http.createServer(app);

// Configure CORS
const corsOptions = {
  origin: "*", // Allow all origins
  methods: ["GET", "POST"],
  credentials: true,
};

// Middleware
app.use(cors(corsOptions));
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Initialize Socket.io
const io = initializeSocketIO(server);
if (!io) {
  console.error(
    "Failed to initialize Socket.io. WhatsApp Web integration may not work properly."
  );
}

// Routes
app.use("/api", stripeRoutes);
app.use("/api", subscriptionRoutes);
app.use("/whatsapp", whatsappRouter);

// WhatsApp Web.js route
app.get("/whatsapp-web", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "whatsapp-web.html"));
});

// Initialize WhatsApp Web.js client
initializeWhatsAppWeb(app);

// Default route
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.get("/pricing", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "pricing.html"));
});

// WhatsApp test page
app.get("/whatsapp-test", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "whatsapp-test.html"));
});

// Success page after payment
app.get("/success", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "success.html"));
});

// Subscription management page
app.get("/manage-subscription", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "manage-subscription.html"));
});

// Twilio WhatsApp webhook endpoint
app.post(
  "/webhook",
  express.raw({ type: "application/x-www-form-urlencoded" }),
  async (req, res) => {
    try {
      // Parse the raw body from Twilio
      const body = req.body.toString("utf8");
      const params = new URLSearchParams(body);
      const payload = Object.fromEntries(params);

      // Log the parsed webhook payload for debugging
      console.log("Webhook payload:", payload);

      // Verify the request is coming from Twilio
      if (!payload || !payload.Body) {
        console.error("Invalid webhook payload");
        return res.status(400).send("Invalid webhook payload");
      }

      // Extract message details from Twilio's webhook payload
      const messageBody = payload.Body;
      const from = payload.From.replace("whatsapp:", "");

      // Handle media (images)
      let mediaUrl = null;
      if (payload.NumMedia && parseInt(payload.NumMedia) > 0) {
        mediaUrl = payload.MediaUrl0;
        console.log("Received media URL:", mediaUrl);
      }

      // Log incoming message for debugging
      console.log("Received message from:", from);
      console.log("Message body:", messageBody);

      // Analyze the food using our chatbot
      const analysis = await analyzeFood(messageBody, mediaUrl);

      // Send the response back via WhatsApp
      await sendWhatsAppMessage(from, analysis);

      // Send TwiML response
      res.type("text/xml").send("<Response></Response>");
    } catch (error) {
      console.error("Webhook error:", error);
      res.status(500).send(error.message);
    }
  }
);

// Chat test page
app.get("/chat", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "chat.html"));
});

// Analyze food endpoint
app.post("/api/analyze-food", async (req, res) => {
  try {
    const { message, image, phone } = req.body;

    // Validate input
    if (!phone) {
      return res.status(400).json({ error: "Phone number is required" });
    }

    if (!message && !image) {
      return res.status(400).json({ error: "Message or image is required" });
    }

    // Handle multiple images
    let images = null;
    if (image) {
      // Convert to array if single image
      images = Array.isArray(image) ? image : [image];

      // Validate each image
      for (const img of images) {
        if (!img.startsWith("data:image") && !img.startsWith("http")) {
          return res
            .status(400)
            .json({ error: "Invalid image format. Must be base64 or URL." });
        }
      }
    }

    // Use the existing analyzeFood function with proper image handling
    const analysis = await analyzeFood(message || "", images);

    res.json({ message: analysis });
  } catch (error) {
    console.error("Error analyzing food:", error);
    res.status(500).json({
      error: "Failed to analyze food",
      message: error.message,
    });
  }
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error("Server error:", err);
  res.status(500).json({ error: "Internal server error" });
});

// Export for Firebase Functions
export const api = functions.https.onRequest(app);

// Export individual endpoints for better performance
export const whatsappWebhook = functions.https.onRequest((req, res) => {
  if (req.method === "POST" && (req.path === "/webhook" || req.path === "/")) {
    return app(req, res);
  }
  res.status(404).send("Not Found");
});

export const whatsappSendMessage = functions.https.onRequest((req, res) => {
  if (
    req.method === "POST" &&
    (req.path === "/send-message" || req.path === "/")
  ) {
    return app(req, res);
  }
  res.status(404).send("Not Found");
});
