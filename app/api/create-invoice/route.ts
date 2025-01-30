const CrypoBotAPI = require("crypto-bot-api")

const TOKEN = "328886:AAihIGqb5RXRpiTg7sDyl26lTvPneMZwP1P"
const client = new CrypoBotAPI(TOKEN)

export async function POST(req: Request) {
  try {
    const { amount, asset } = await req.json()

    // Create invoice in USDT
    const invoice = await client.createInvoice({
      amount: Number(amount),
      asset: "USDT", // Always create invoice in USDT
    })

    console.log("Created invoice:", invoice)

    return new Response(JSON.stringify(invoice), {
      headers: { "Content-Type": "application/json" },
    })
  } catch (error) {
    console.error("Error creating invoice:", error)
    return new Response(JSON.stringify({ error: "Failed to create invoice" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    })
  }
}

