import { NextResponse } from 'next/server';
import { sendTelegramMessage } from '@/lib/telegram';

export async function POST(req: Request) {
  try {
    const { chatId, text } = await req.json();
    
    if (!chatId || !text) {
      return NextResponse.json({ 
        success: false, 
        error: 'chatId и text обязательны' 
      }, { status: 400 });
    }

    // Отправка сообщения через Telegram API
    const result = await sendTelegramMessage(chatId, text);
    
    return NextResponse.json({ 
      success: true, 
      result 
    });
  } catch (error) {
    console.error('[TELEGRAM API] Ошибка отправки сообщения:', error);
    return NextResponse.json({ 
      success: false, 
      error: error instanceof Error ? error.message : 'Ошибка отправки сообщения' 
    }, { status: 500 });
  }
} 