import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const data = await request.json();
    const { message, userId } = data;
    
    if (!userId) {
      return NextResponse.json({ error: 'Missing userId parameter' }, { status: 400 });
    }
    
    const BOT_TOKEN = '7755698921:AAES7V3PZNa2Z9u-Z09uvmdDtxqcNDagZMg';
    
    try {
      const response = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          chat_id: userId,
          text: message,
          parse_mode: 'HTML'
        }),
      });
      
      if (!response.ok) {
        const backupResponse = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            chat_id: '-1001998384963',
            text: `Повідомлення для користувача ${userId}: ${message}\n\n(Не вдалося відправити безпосередньо користувачу)`,
            parse_mode: 'HTML'
          }),
        });
        
        console.log('Backup notification sent:', backupResponse.ok);
      }
      
      return NextResponse.json({ success: true });
    } catch (error) {
      console.error('Error sending Telegram notification:', error);
      return NextResponse.json({ error: 'Failed to send notification' }, { status: 500 });
    }
  } catch (error) {
    console.error('Error processing request:', error);
    return NextResponse.json({ error: 'Error processing request' }, { status: 400 });
  }
} 