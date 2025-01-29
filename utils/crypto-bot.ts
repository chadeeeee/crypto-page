const CRYPTO_BOT_API_TOKEN = process.env.NEXT_PUBLIC_CRYPTO_BOT_TOKEN

interface CreateInvoiceParams {
  asset: string
  amount: number
}

export async function createCryptoBotInvoice({ asset, amount }: CreateInvoiceParams) {
  if (!CRYPTO_BOT_API_TOKEN) {
    throw new Error("CryptoBot API token is not configured")
  }

  const response = await fetch(`https://pay.crypt.bot/api/createInvoice`, {
    method: "POST",
    headers: {
      "Crypto-Pay-API-Token": CRYPTO_BOT_API_TOKEN,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      asset,
      amount,
      description: `Deposit ${amount} ${asset}`,
      paid_btn_name: "return",
      paid_btn_url: window.location.origin,
    }),
  })

  const data = await response.json()
  if (!response.ok) {
    throw new Error(data.error || "Failed to create invoice")
  }

  return data
}

export async function getWalletBalance() {
  if (!CRYPTO_BOT_API_TOKEN) {
    throw new Error("CryptoBot API token is not configured")
  }

  const response = await fetch(`https://pay.crypt.bot/api/getBalance`, {
    headers: {
      "Crypto-Pay-API-Token": CRYPTO_BOT_API_TOKEN,
    },
  })

  const data = await response.json()
  if (!response.ok) {
    throw new Error(data.error || "Failed to get balance")
  }

  return data.result
}

