const CrypoBotAPI = require('crypto-bot-api')

const client = new CrypoBotAPI('328886:AA04MEO0b6pD9f4iGsk7xxEd5wdXcHAGT91')

export enum CurrencyType {
  Fiat = 'fiat',
  Crypto = 'crypto',
}

interface CreateInvoiceParams {
  amount: number
  currencyType: CurrencyType
  asset?: string
  fiat?: string
}

const CRYPTO_BOT_API_TOKEN = process.env.NEXT_PUBLIC_CRYPTO_BOT_TOKEN

export async function createCryptoBotInvoice({
  amount,
  currencyType,
  asset,
  fiat,
}: CreateInvoiceParams) {
  if (!CRYPTO_BOT_API_TOKEN) {
    throw new Error('CryptoBot API token is not configured')
  }

  const payload: Record<string, any> = {
    amount,
  }

  if (currencyType === CurrencyType.Fiat) {
    payload.currencyType = 'fiat'
    payload.fiat = fiat
  } else {
    payload.asset = asset
  }

  try {
    // const response = await fetch(`https://pay.crypt.bot/api/createInvoice`, {
    //   method: "POST",
    //   headers: {
    //     "Crypto-Pay-API-Token": CRYPTO_BOT_API_TOKEN,
    //     "Content-Type": "application/json",
    //   },
    //   body: JSON.stringify({
    //     ...payload,
    //     description: `Deposit ${amount} ${fiat || asset}`,
    //     paid_btn_name: "return",
    //     paid_btn_url: window.location.origin,
    //   }),
    // }
    client
      .createInvoice({
        amount: '${amount}',
        asset: '${fiat || asset}',
        description: 'Пополнение в боте BTSE Trade Bot',
        isAllowAnonymous: false,
        payload: payload,
      })
      .then((invoice) => {
        // Send invoice.payUrl to user

        console.log(invoice)
      })
  } catch (error) {
    console.error('Error creating invoice:', error)
    throw error
  }
}

export async function getWalletBalance() {
  try {
    const response = await fetch('/api/wallet-balance', {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`)
    }

    const data = await response.json()
    return data
  } catch (error) {
    console.error('Error fetching wallet balance:', error)
    throw new Error('Failed to fetch wallet balance')
  }
}
