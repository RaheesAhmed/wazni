import pkg from "whatsapp-web.js";
const { Client, LocalAuth, MessageMedia } = pkg;
import { analyzeFood } from "./chatbot.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Server } from "socket.io";
import http from "http";
import express from "express";

// Get directory name
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, "..", "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
  console.log("Created uploads directory");
}

// Global variables
let whatsappClient = null;
let io = null;
let qrCode = null;
let clientState = "initializing"; // initializing, qr, authenticated, ready, disconnected

// Initialize Socket.io
export function initializeSocketIO(server) {
  try {
    io = new Server(server, {
      cors: {
        origin: "*", // Allow all origins
        methods: ["GET", "POST"],
      },
      transports: ["websocket", "polling"], // Enable both WebSocket and polling
    });

    io.on("connection", (socket) => {
      console.log("New client connected");

      // Send current state to new client
      socket.emit("status", { state: clientState });

      // If QR code is available, send it
      if (qrCode && clientState === "qr") {
        socket.emit("qr", qrCode);
      }

      socket.on("disconnect", () => {
        console.log("Client disconnected");
      });

      // Handle test message requests from frontend
      socket.on("send_test_message", async (data) => {
        try {
          if (!whatsappClient || clientState !== "ready") {
            socket.emit("message_result", {
              success: false,
              error: "WhatsApp client is not ready",
            });
            return;
          }

          const { phoneNumber, message } = data;
          if (!phoneNumber || !message) {
            socket.emit("message_result", {
              success: false,
              error: "Phone number and message are required",
            });
            return;
          }

          // Clean the phone number (remove any non-digit characters)
          const cleanNumber = phoneNumber.replace(/\D/g, "");
          const chatId = `${cleanNumber}@c.us`;

          // Send the message
          const sentMessage = await whatsappClient.sendMessage(chatId, message);

          socket.emit("message_result", {
            success: true,
            messageId: sentMessage.id._serialized,
            to: chatId,
          });
        } catch (error) {
          console.error("Error sending test message:", error);
          socket.emit("message_result", {
            success: false,
            error: error.message,
          });
        }
      });
    });

    return io;
  } catch (error) {
    console.error("Error initializing Socket.io:", error);
    return null;
  }
}

// Initialize WhatsApp Web.js client
export function initializeWhatsAppWeb(expressApp) {
  // Create WhatsApp client
  whatsappClient = new Client({
    puppeteer: {
      headless: true, // Run in headless mode for server environment
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-accelerated-2d-canvas",
        "--no-first-run",
        "--no-zygote",
        "--disable-gpu",
        "--disable-extensions",
        "--disable-software-rasterizer",
        "--disable-features=site-per-process",
        "--ignore-certificate-errors",
      ],
      timeout: 120000, // Increase timeout to 2 minutes
    },
    authStrategy: new LocalAuth({
      dataPath: path.join(__dirname, "..", "whatsapp-session"), // Session data path
    }),
    webVersionCache: {
      type: "remote",
      remotePath:
        "https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/2.2411.2.html",
    },
    authTimeoutMs: 120000, // Increase timeout for authentication
    qrTimeout: 60000, // Increase timeout for QR code generation
    restartOnAuthFail: true, // Restart if authentication fails
  });

  // Set up event handlers
  whatsappClient.on("qr", (qr) => {
    console.log("QR Code received");

    // Make sure the QR code is a string
    qrCode = qr.toString();
    clientState = "qr";

    // Broadcast QR code to all connected clients
    if (io) {
      console.log("Emitting QR code to clients");
      io.emit("qr", qrCode);
      io.emit("status", {
        state: "qr",
        message: "Please scan the QR code with your WhatsApp app.",
      });
    }
  });

  whatsappClient.on("ready", () => {
    console.log("WhatsApp client is ready");
    clientState = "ready";

    // Broadcast ready status to all connected clients
    if (io) {
      io.emit("status", { state: "ready" });
    }
  });

  whatsappClient.on("authenticated", () => {
    console.log("WhatsApp client is authenticated");
    clientState = "authenticated";

    // Broadcast authenticated status to all connected clients
    if (io) {
      io.emit("status", { state: "authenticated" });
    }
  });

  whatsappClient.on("auth_failure", (msg) => {
    console.error("Authentication failure:", msg);
    clientState = "auth_failure";

    // Broadcast auth failure status to all connected clients
    if (io) {
      io.emit("status", { state: "auth_failure", message: msg });
    }
  });

  whatsappClient.on("disconnected", (reason) => {
    console.log("WhatsApp client was disconnected:", reason);
    clientState = "disconnected";

    // Broadcast disconnected status to all connected clients
    if (io) {
      io.emit("status", { state: "disconnected", reason });
    }
  });

  // Handle incoming messages
  whatsappClient.on("message", async (message) => {
    // Skip messages sent by yourself
    if (message.fromMe) {
      return;
    }

    console.log("Incoming message from:", message.from);
    console.log("Message body:", message.body);

    try {
      // Mark the message as seen
      await whatsappClient.sendSeen(message.from);

      // Check if message has media
      let mediaUrl = null;
      if (message.hasMedia) {
        console.log("Message has media, downloading...");
        const media = await message.downloadMedia();

        // Save media to file
        if (media) {
          const mediaPath = path.join(
            uploadsDir,
            `${Date.now()}-${message.id.id}.${getExtensionFromMimeType(
              media.mimetype
            )}`
          );
          fs.writeFileSync(mediaPath, Buffer.from(media.data, "base64"));
          console.log("Media saved to:", mediaPath);
          mediaUrl = mediaPath;
        }
      }

      // Process the message
      let response;

      // Check if it's a food analysis request
      if (
        message.body.toLowerCase().includes("food") ||
        message.body.toLowerCase().includes("analyze") ||
        message.hasMedia
      ) {
        // Analyze food
        response = await analyzeFood(message.body, mediaUrl);
        console.log("Food analysis response:", response);
      } else {
        // Default response for other messages
        response = `Thank you for your message: "${message.body}"\n\nTo analyze food, please include the word "analyze" or "food" in your message, or send a photo of your meal.`;
      }

      // Send the response
      const sentMessage = await whatsappClient.sendMessage(
        message.from,
        response
      );
      console.log("Response sent successfully");

      // Broadcast message event to all connected clients
      if (io) {
        io.emit("new_message", {
          from: message.from,
          body: message.body,
          hasMedia: message.hasMedia,
          timestamp: message.timestamp,
          response: response,
        });
      }
    } catch (error) {
      console.error("Error processing message:", error.message);

      try {
        const errorMsg = await whatsappClient.sendMessage(
          message.from,
          "There was an error processing your request. Please try again later."
        );
      } catch (sendError) {
        console.error("Failed to send error message:", sendError.message);
      }
    }
  });

  // Initialize the client
  console.log("Initializing WhatsApp Web client...");
  whatsappClient
    .initialize()
    .then(() => {
      console.log("WhatsApp Web client initialized successfully");
    })
    .catch((err) => {
      console.error("Error initializing WhatsApp Web client:", err.message);
      clientState = "error";

      // Broadcast error status to all connected clients
      if (io) {
        io.emit("status", { state: "error", message: err.message });
      }
    });

  // If Express app is provided, set up API endpoints
  if (expressApp) {
    setupApiEndpoints(expressApp);
  }

  return whatsappClient;
}

// Set up API endpoints for WhatsApp Web.js
function setupApiEndpoints(app) {
  // Get client status
  app.get("/api/whatsapp-web/status", (req, res) => {
    res.json({ state: clientState });
  });

  // Get QR code
  app.get("/api/whatsapp-web/qr", (req, res) => {
    if (qrCode && clientState === "qr") {
      res.json({ qr: qrCode });
    } else {
      res.status(404).json({ error: "QR code not available" });
    }
  });

  // Send test message
  app.post("/api/whatsapp-web/send", async (req, res) => {
    try {
      if (!whatsappClient || clientState !== "ready") {
        return res.status(400).json({ error: "WhatsApp client is not ready" });
      }

      const { phoneNumber, message } = req.body;
      if (!phoneNumber || !message) {
        return res
          .status(400)
          .json({ error: "Phone number and message are required" });
      }

      // Clean the phone number (remove any non-digit characters)
      const cleanNumber = phoneNumber.replace(/\D/g, "");
      const chatId = `${cleanNumber}@c.us`;

      // Send the message
      const sentMessage = await whatsappClient.sendMessage(chatId, message);

      res.json({
        success: true,
        messageId: sentMessage.id._serialized,
        to: chatId,
      });
    } catch (error) {
      console.error("Error sending message:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Analyze food and send result
  app.post("/api/whatsapp-web/analyze", async (req, res) => {
    try {
      if (!whatsappClient || clientState !== "ready") {
        return res.status(400).json({ error: "WhatsApp client is not ready" });
      }

      const { phoneNumber, foodDescription } = req.body;
      if (!phoneNumber || !foodDescription) {
        return res
          .status(400)
          .json({ error: "Phone number and food description are required" });
      }

      // Clean the phone number (remove any non-digit characters)
      const cleanNumber = phoneNumber.replace(/\D/g, "");
      const chatId = `${cleanNumber}@c.us`;

      // Analyze food
      const response = await analyzeFood(foodDescription);

      // Send the analysis
      const sentMessage = await whatsappClient.sendMessage(chatId, response);

      res.json({
        success: true,
        analysis: response,
        messageId: sentMessage.id._serialized,
        to: chatId,
      });
    } catch (error) {
      console.error("Error analyzing food:", error);
      res.status(500).json({ error: error.message });
    }
  });
}

// Helper function to get file extension from MIME type
function getExtensionFromMimeType(mimeType) {
  const types = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/gif": "gif",
    "image/webp": "webp",
    "video/mp4": "mp4",
    "audio/ogg": "ogg",
    "audio/mpeg": "mp3",
  };
  return types[mimeType] || "dat";
}

// Export the WhatsApp client
export function getWhatsAppClient() {
  return whatsappClient;
}

// Export client state
export function getClientState() {
  return clientState;
}
