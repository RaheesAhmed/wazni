import express from "express";
import twilio from "twilio";
import dotenv from "dotenv";
import pkg from "twilio/lib/twiml/MessagingResponse.js";
const { MessagingResponse } = pkg;

// Load environment variables
dotenv.config();

// Initialize Twilio client
const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const client = twilio(accountSid, authToken);
const fromNumber = process.env.MY_PHONE_NUMBER || "whatsapp:+14155238886";

// Create Express router
const router = express.Router();

/**
 * Send a WhatsApp message
 * @param {string} to - Recipient's phone number with WhatsApp prefix (whatsapp:+1234567890)
 * @param {string} body - Message text
 * @param {Array} mediaUrl - Optional array of media URLs
 * @returns {Promise} - Twilio message object
 */
export async function sendWhatsAppMessage(to, body, mediaUrl = []) {
  try {
    // Ensure the 'to' number has the WhatsApp prefix
    const toNumber = to.startsWith("whatsapp:") ? to : `whatsapp:${to}`;

    const messageOptions = {
      body,
      from: fromNumber,
      to: toNumber,
    };

    // Add media if provided
    if (mediaUrl && mediaUrl.length > 0) {
      messageOptions.mediaUrl = mediaUrl;
    }

    const message = await client.messages.create(messageOptions);
    console.log(`Message sent with SID: ${message.sid}`);
    return message;
  } catch (error) {
    console.error("Error sending WhatsApp message:", error);
    throw error;
  }
}

/**
 * Send a template message (for first contact)
 * @param {string} to - Recipient's phone number with WhatsApp prefix
 * @returns {Promise} - Twilio message object
 */
export async function sendTemplateMessage(to) {
  try {
    const toNumber = to.startsWith("whatsapp:") ? to : `whatsapp:${to}`;

    // Using a Twilio pre-approved template for first contact
    const message = await client.messages.create({
      from: fromNumber,
      body: "Your Wazni.ai code is: 123456",
      to: toNumber,
    });

    console.log(`Template message sent with SID: ${message.sid}`);
    return message;
  } catch (error) {
    console.error("Error sending template message:", error);
    throw error;
  }
}

/**
 * Send a welcome message to a new user
 * @param {string} to - Recipient's phone number with WhatsApp prefix
 * @returns {Promise} - Twilio message object
 */
export async function sendWelcomeMessage(to) {
  try {
    const toNumber = to.startsWith("whatsapp:") ? to : `whatsapp:${to}`;

    const welcomeMessage =
      "Welcome to Wazni! 🎉 Thank you for subscribing. You can now start analyzing your food by sending me text messages or photos of your meals. I'm here to help you make healthier choices! 🥗";

    const message = await client.messages.create({
      body: welcomeMessage,
      from: fromNumber,
      to: toNumber,
    });

    console.log(`Welcome message sent with SID: ${message.sid}`);
    return message;
  } catch (error) {
    console.error("Error sending welcome message:", error);
    throw error;
  }
}

// Webhook endpoint to receive WhatsApp messages
router.post("/webhook", express.urlencoded({ extended: false }), (req, res) => {
  const { Body, From, NumMedia } = req.body;
  console.log(`Received message from ${From}: ${Body}`);

  // Create a TwiML response
  const twiml = new MessagingResponse();

  // Process the incoming message
  // This is where you would integrate with your AI or other business logic
  if (Body.toLowerCase().includes("hello")) {
    twiml.message("Hello from Wazni.ai! How can I help you today?");
  } else if (Body.toLowerCase().includes("help")) {
    twiml.message(
      "You can ask me about food analysis, nutrition information, or dietary recommendations."
    );
  } else {
    twiml.message(
      "Thank you for your message. Our AI is processing your request."
    );

    // Here you would typically call your AI processing function
    // For example: processMessageWithAI(Body, From);
  }

  // Send the response
  res.writeHead(200, { "Content-Type": "text/xml" });
  res.end(twiml.toString());
});

// Status webhook to track message delivery
router.post("/status", (req, res) => {
  const messageSid = req.body.MessageSid;
  const messageStatus = req.body.MessageStatus;

  console.log(`Message ${messageSid} has status: ${messageStatus}`);

  res.sendStatus(200);
});

// API endpoint to send a WhatsApp message from the web interface
router.post("/send-message", express.json(), async (req, res) => {
  try {
    const { to, body, mediaUrl } = req.body;

    if (!to) {
      return res.status(400).json({ error: "Phone number is required" });
    }

    if (!body && !mediaUrl) {
      return res
        .status(400)
        .json({ error: "Message body or media URL is required" });
    }

    const message = await sendWhatsAppMessage(
      to,
      body,
      mediaUrl ? [mediaUrl] : []
    );

    res.json({
      success: true,
      message: "Message sent successfully",
      sid: message.sid,
      status: message.status,
    });
  } catch (error) {
    console.error("Error sending message from web interface:", error);
    res.status(500).json({
      success: false,
      error: "Failed to send message",
      message: error.message,
    });
  }
});

// API endpoint to send a template message from the web interface
router.post("/send-template", express.json(), async (req, res) => {
  try {
    const { to } = req.body;

    if (!to) {
      return res.status(400).json({ error: "Phone number is required" });
    }

    const message = await sendTemplateMessage(to);

    res.json({
      success: true,
      message: "Template message sent successfully",
      sid: message.sid,
      status: message.status,
    });
  } catch (error) {
    console.error("Error sending template message from web interface:", error);
    res.status(500).json({
      success: false,
      error: "Failed to send template message",
      message: error.message,
    });
  }
});

export { router as whatsappRouter };

// Example usage
// sendWhatsAppMessage('whatsapp:+1234567890', 'Hello from Wazni.ai!');
