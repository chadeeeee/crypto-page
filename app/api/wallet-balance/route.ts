import { NextResponse } from "next/server"

const CRYPTO_BOT_API_TOKEN = process.env.NEXT_PUBLIC_CRYPTO_BOT_TOKEN

export async function GET() {
  if (!CRYPTO_BOT_API_TOKEN) {
    return NextResponse.json({ error: "CryptoBot API token is not configured" }, { status: 500 })
  }

  try {
    const response = await fetch("https://pay.crypt.bot/api/getBalance", {
      headers: {
        "Crypto-Pay-API-Token": CRYPTO_BOT_API_TOKEN,
      },
    })

    const data = await response.json()
    if (!response.ok) {
      throw new Error(data.error || "Failed to get balance")
    }

    return NextResponse.json(data.result)
  } catch (error) {
    console.error("Error fetching wallet balance:", error)
    return NextResponse.json({ error: "Failed to fetch wallet balance" }, { status: 500 })
  }
}

