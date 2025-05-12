import { NextResponse } from 'next/server';

export async function GET(
  request: Request,
  { params }: { params: { symbol: string } }
) {
  const symbol = params.symbol;
  
  if (!symbol) {
    return NextResponse.json({ success: false, error: "Missing symbol parameter" }, { status: 400 });
  }
  
  try {
    console.log(`Fetching data for ${symbol}USDT from Binance API via proxy...`);
    const response = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${symbol}USDT`);
    
    if (!response.ok) {
      throw new Error(`Binance API error: ${response.status}`);
    }
    
    const responseText = await response.text();
    let pairData;
    
    try {
      pairData = JSON.parse(responseText);
    } catch (jsonError) {
      console.error("Failed to parse Binance response:", jsonError);
      console.error("Raw response:", responseText.substring(0, 500));
      throw new Error("Invalid JSON in Binance response");
    }
    
    // Format the data
    const formattedPair = {
      id: `${symbol}/USDT`,
      name: symbol,
      base: symbol,
      price: parseFloat(pairData.lastPrice),
      change: parseFloat(pairData.priceChangePercent),
      icon: `https://s2.coinmarketcap.com/static/img/coins/64x64/1.png`,
      bgColor: 'bg-white',
    };
    
    return NextResponse.json({ 
      success: true, 
      pair: formattedPair,
      rawData: pairData
    });
    
  } catch (error: any) {
    console.error(`Error in trading-pairs API:`, error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch trading pair data" },
      { status: 500 }
    );
  }
}
