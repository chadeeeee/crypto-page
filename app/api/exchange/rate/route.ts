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