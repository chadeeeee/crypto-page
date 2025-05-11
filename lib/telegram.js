// src/lib/telegram.js (or wherever it is)
// Make sure to install node-fetch if using older Node: npm install node-fetch
// Or use global fetch if available in your Node/Next.js version
// import fetch from 'node-fetch'; // Or remove if using global fetch

const BOT_TOKEN = "7755698921:AAES7V3PZNa2Z9u-Z09uvmdDtxqcNDagZMg";
const BASE_URL = `https://api.telegram.org/bot${BOT_TOKEN}`;

export async function sendTelegramMessage(chatId, text) {
  if (!BOT_TOKEN) {
    console.error("TELEGRAM_BOT_TOKEN environment variable is not set!");
    throw new Error("Telegram bot token is missing."); // Make sure to throw an error
  }

  const url = `${BASE_URL}/sendMessage`;
  console.log(`Sending to URL: ${url}, Chat ID: ${chatId}`); // Add logging inside

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        chat_id: String(chatId), // Ensure chat_id is a string or number as required by API
        text: text,
        // parse_mode: 'MarkdownV2' // Optional: If using markdown
      }),
    });

    // Safely parse the response
    let responseData;
    try {
      const responseText = await response.text();
      try {
        responseData = responseText ? JSON.parse(responseText) : {};
      } catch (jsonError) {
        console.error("Failed to parse response as JSON:", responseText);
        responseData = { ok: false, error: "Invalid JSON response" };
      }
    } catch (textError) {
      console.error("Failed to read response text:", textError);
      responseData = { ok: false, error: "Failed to read response" };
    }

    if (!response.ok) {
      // Telegram API returned an error
      console.error(`Telegram API Error: Status ${response.status}`, responseData);
      throw new Error(`Telegram request failed: ${responseData.description || 'Unknown error'}`);
    }

    console.log("Telegram message sent successfully. Response:", responseData);
    return responseData; // Success

  } catch (error) {
    console.error(`Error sending message to chat ID ${chatId}:`, error);
    // Re-throw the error so the calling function (your API route) catches it
    throw error;
  }
}