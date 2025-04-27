import { NextResponse } from "next/server";

// Hard-coded conversion rates for demo purposes
// In a real application, you would fetch these from a currency rate API
const RATES = {
  RUB_USDT: 0.011,   // 1 RUB = 0.011 USDT
  USDT_RUB: 90.91,   // 1 USDT = 90.91 RUB
  BTC_USDT: 66000,   // 1 BTC = 66000 USDT
  USDT_BTC: 0.0000151, // 1 USDT = 0.0000151 BTC
  ETH_USDT: 3070,    // 1 ETH = 3070 USDT
  USDT_ETH: 0.000326, // 1 USDT = 0.000326 ETH
  KZT_USDT: 0.0022,  // 1 KZT = 0.0022 USDT
  USDT_KZT: 454.55,  // 1 USDT = 454.55 KZT
  BYN_USDT: 0.31,    // 1 BYN = 0.31 USDT
  USDT_BYN: 3.23,    // 1 USDT = 3.23 BYN
  TON_USDT: 5,       // 1 TON = 5 USDT
  USDT_TON: 0.2,     // 1 USDT = 0.2 TON
  BNB_USDT: 550,     // 1 BNB = 550 USDT
  USDT_BNB: 0.00181, // 1 USDT = 0.00181 BNB
  SOL_USDT: 140,     // 1 SOL = 140 USDT
  USDT_SOL: 0.00714, // 1 USDT = 0.00714 SOL
  DOGE_USDT: 0.16,   // 1 DOGE = 0.16 USDT
  USDT_DOGE: 6.25,   // 1 USDT = 6.25 DOGE
  ADA_USDT: 0.45,    // 1 ADA = 0.45 USDT
  USDT_ADA: 2.22,    // 1 USDT = 2.22 ADA
  TRX_USDT: 0.12,    // 1 TRX = 0.12 USDT
  USDT_TRX: 8.33,    // 1 USDT = 8.33 TRX
  DOT_USDT: 7,       // 1 DOT = 7 USDT
  USDT_DOT: 0.1429,  // 1 USDT = 0.1429 DOT
  LINK_USDT: 15,     // 1 LINK = 15 USDT
  USDT_LINK: 0.0667, // 1 USDT = 0.0667 LINK
  LTC_USDT: 80,      // 1 LTC = 80 USDT
  USDT_LTC: 0.0125,  // 1 USDT = 0.0125 LTC
  UNI_USDT: 10,      // 1 UNI = 10 USDT
  USDT_UNI: 0.1,     // 1 USDT = 0.1 UNI
  ETC_USDT: 25,      // 1 ETC = 25 USDT
  USDT_ETC: 0.04,    // 1 USDT = 0.04 ETC
  APT_USDT: 8,       // 1 APT = 8 USDT
  USDT_APT: 0.125,   // 1 USDT = 0.125 APT
  FIL_USDT: 5,       // 1 FIL = 5 USDT
  USDT_FIL: 0.2,     // 1 USDT = 0.2 FIL
  RENDER_USDT: 7,    // 1 RENDER = 7 USDT
  USDT_RENDER: 0.1429, // 1 USDT = 0.1429 RENDER
  ATOM_USDT: 9,      // 1 ATOM = 9 USDT
  USDT_ATOM: 0.1111, // 1 USDT = 0.1111 ATOM
  OP_USDT: 3,        // 1 OP = 3 USDT
  USDT_OP: 0.3333,   // 1 USDT = 0.3333 OP
  GRT_USDT: 0.17,    // 1 GRT = 0.17 USDT
  USDT_GRT: 5.8824,  // 1 USDT = 5.8824 GRT
  AAVE_USDT: 100,    // 1 AAVE = 100 USDT
  USDT_AAVE: 0.01,   // 1 USDT = 0.01 AAVE
  NOT_USDT: 0.01,    // 1 NOT = 0.01 USDT
  USDT_NOT: 100,     // 1 USDT = 100 NOT
  USDC_USDT: 1,      // 1 USDC = 1 USDT
  USDT_USDC: 1,      // 1 USDT = 1 USDC
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');
  const amountStr = url.searchParams.get('amount');

  // Validate input parameters
  if (!from || !to || !amountStr) {
    return NextResponse.json({ 
      success: false, 
      error: "Missing required parameters: from, to, amount" 
    }, { status: 400 });
  }

  const amount = parseFloat(amountStr);
  if (isNaN(amount) || amount <= 0) {
    return NextResponse.json({ 
      success: false, 
      error: "Invalid amount: must be a positive number" 
    }, { status: 400 });
  }

  // Normalize currency symbols
  const fromCurrency = from.toUpperCase();
  const toCurrency = to.toUpperCase();

  try {
    // Get the exchange rate
    const rate = getExchangeRate(fromCurrency, toCurrency);
    
    if (rate <= 0) {
      return NextResponse.json({ 
        success: false, 
        error: `Exchange rate not available for ${fromCurrency} to ${toCurrency}` 
      }, { status: 400 });
    }

    // Calculate the converted amount
    const convertedAmount = amount * rate;

    // Format the response 
    return NextResponse.json({ 
      success: true,
      from: fromCurrency,
      to: toCurrency,
      amount: amount,
      rate: rate,
      convertedAmount: convertedAmount,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error calculating exchange rate:', error);
    return NextResponse.json({ 
      success: false, 
      error: "Failed to calculate exchange rate" 
    }, { status: 500 });
  }
}

// Helper to get the exchange rate between two currencies
function getExchangeRate(from: string, to: string): number {
  // If same currency, rate is 1:1
  if (from === to) return 1;

  // Direct lookup
  const rateKey = `${from}_${to}`;
  if (RATES[rateKey]) return RATES[rateKey];

  // Reverse lookup
  const reverseRateKey = `${to}_${from}`;
  if (RATES[reverseRateKey]) return 1 / RATES[reverseRateKey];

  // Try to convert via USDT (if both currencies have USDT rates)
  const fromToUsdtKey = `${from}_USDT`;
  const usdtToToKey = `USDT_${to}`;

  if (RATES[fromToUsdtKey] && RATES[usdtToToKey]) {
    return RATES[fromToUsdtKey] * RATES[usdtToToKey];
  }

  // If we can't find the rate, return a reasonable default or error value
  console.error(`No exchange rate available for ${from} to ${to}`);
  return 0;
} 