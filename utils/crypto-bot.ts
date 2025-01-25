const CrypoBotAPI = require('crypto-bot-api');

const client = new CrypoBotAPI('328886:AA04MEO0b6pD9f4iGsk7xxEd5wdXcHAGT91');

export interface CreateInvoiceParams {
  asset: string
  amount: number
  currencyType: CurrencyType
  fiat?: string
}

export interface CreateInvoiceResponse {
  pay_url: string
}

export async function createCryptoBotInvoice(params: CreateInvoiceParams): Promise<CreateInvoiceResponse> {
  const CRYPTO_BOT_API_TOKEN = process.env.NEXT_PUBLIC_CRYPTO_BOT_TOKEN

  if (!CRYPTO_BOT_API_TOKEN) {
    throw new Error("CryptoBot API token is not configured")
  }

  try {
    const response = await fetch(`https://pay.crypt.bot/api/createInvoice`, {
      method: "POST",
      headers: {
        "Crypto-Pay-API-Token": CRYPTO_BOT_API_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(params),
    })
    client.createInvoice({
      amount: 9.5,
      asset: 'TON',
      description: 'Pay order in SuperShop',
      isAllowAnonymous: false,
      payload: 'order12345'
    }).then(invoice => {
      // Send invoice.payUrl to user
    
      console.log(invoice);
    });

    const data = await response.json()
    if (!response.ok) {
      throw new Error(data.error || "Failed to create invoice")
    }

    return data.result
  } catch (error) {
    console.error("Error creating invoice:", error)
    throw error
  }
}