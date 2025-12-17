/**
 * LiveKit Room Management Service (Node.js)
 *
 * This service handles creating and managing LiveKit rooms for browser streaming.
 * Replaces the Python livekit_service.py with Node.js implementation.
 *
 * Run this as a separate service that FastAPI can call via HTTP.
 */

import express from "express";
import cors from "cors";
import { AccessToken, RoomServiceClient } from "livekit-server-sdk";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = process.env.LIVEKIT_SERVICE_PORT || 3002;

app.use(cors());
app.use(express.json());

const LIVEKIT_URL = process.env.LIVEKIT_URL || "ws://localhost:7880";
const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY;
const LIVEKIT_API_SECRET = process.env.LIVEKIT_API_SECRET;

if (!LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
  console.error(
    "Error: LIVEKIT_API_KEY and LIVEKIT_API_SECRET must be set in .env file"
  );
  process.exit(1);
}

const roomService = new RoomServiceClient(
  LIVEKIT_URL.replace("ws://", "http://").replace("wss://", "https://"),
  LIVEKIT_API_KEY,
  LIVEKIT_API_SECRET
);

/**
 * Generate an access token for a participant
 */
async function generateToken(roomName, participantName, isAgent = false) {
  try {
    const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
      identity: participantName,
      name: participantName,
    });

    at.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    if (isAgent) {
      at.addGrant({
        agent: true,
      });
    }

    const token = await at.toJwt();
    if (typeof token !== "string") {
      throw new Error(`Token generation returned non-string: ${typeof token}`);
    }
    return String(token);
  } catch (error) {
    console.error("Error generating token:", error);
    throw error;
  }
}

// Create room endpoint
app.post("/create-room", async (req, res) => {
  try {
    const { name } = req.body;
    const roomName = name || `room-${Date.now()}`;

    await roomService.createRoom({
      name: roomName,
      emptyTimeout: 10 * 60, // 10 minutes
      maxParticipants: 10,
    });

    console.log(`✅ Created LiveKit room: ${roomName}`);

    res.json({
      name: roomName,
      url: LIVEKIT_URL,
      num_participants: 0,
    });
  } catch (error) {
    console.error("Error creating room:", error);
    res.status(500).json({
      error: "Failed to create room",
      details: error.message,
    });
  }
});

// Get room endpoint
app.get("/get-room/:roomName", async (req, res) => {
  try {
    const { roomName } = req.params;
    const rooms = await roomService.listRooms([roomName]);

    if (rooms.length === 0) {
      return res.status(404).json({ error: `Room ${roomName} not found` });
    }

    res.json({
      name: rooms[0].name,
      url: LIVEKIT_URL,
      num_participants: rooms[0].numParticipants || 0,
    });
  } catch (error) {
    console.error("Error getting room:", error);
    res.status(500).json({
      error: "Failed to get room",
      details: error.message,
    });
  }
});

// Delete room endpoint
app.delete("/delete-room/:roomName", async (req, res) => {
  try {
    const { roomName } = req.params;
    await roomService.deleteRoom(roomName);

    console.log(`✅ Deleted LiveKit room: ${roomName}`);
    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting room:", error);
    res.status(500).json({
      error: "Failed to delete room",
      details: error.message,
    });
  }
});

// Generate token endpoint
app.post("/generate-token", async (req, res) => {
  try {
    const { roomName, participantName = "user", isAgent = false } = req.body;

    if (!roomName) {
      return res.status(400).json({ error: "roomName is required" });
    }

    const token = await generateToken(roomName, participantName, isAgent);

    res.json({
      token: token,
      url: LIVEKIT_URL,
    });
  } catch (error) {
    console.error("Error generating token:", error);
    res.status(500).json({
      error: "Failed to generate token",
      details: error.message,
    });
  }
});

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "livekit-service" });
});

// Start server
app.listen(PORT, () => {
  console.log("=".repeat(60));
  console.log("LiveKit Service (Node.js)");
  console.log("=".repeat(60));
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`LiveKit URL: ${LIVEKIT_URL}`);
  console.log("=".repeat(60));
});
