import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/db-pool";

export async function POST(request: Request) {
  try {
    const { userId } = await request.json();
    
    if (!userId) {
      return NextResponse.json({ error: "userId обов'язковий" }, { status: 400 });
    }
    
    const result = await executeQuery(async (client) => {
      const userTransactionsTable = `transactions_${userId}`;
      const userTable = `user_${userId}`;
      
      // Перевіряємо існування таблиці
      const tableExists = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = $1
        )
      `, [userTransactionsTable]);
      
      if (!tableExists.rows[0].exists) {
        return {
          success: false,
          message: "Таблиця угод не існує"
        };
      }
      
      await client.query('BEGIN');
      
      try {
        // 1. СИЛОЮ встановлюємо статус WIN для всіх відкритих і закритих угод
        await client.query(`
          UPDATE ${userTransactionsTable}
          SET 
            preliminary_result = 'win',
            profit_loss = ABS(amount) * 0.8
          WHERE 1=1
        `);
        
        console.log("Всі угоди змінено на WIN");
        
        // 2. Завершуємо всі відкриті угоди
        const openTrades = await client.query(`
          SELECT * FROM ${userTransactionsTable}
          WHERE status = 'active'
        `);
        
        for (const trade of openTrades.rows) {
          // Оновлюємо статус
          await client.query(`
            UPDATE ${userTransactionsTable}
            SET 
              status = 'completed',
              balance_updated = true
            WHERE id = $1
          `, [trade.id]);
          
          // Додаємо прибуток до балансу
          const profit = parseFloat(trade.amount) * 0.8;
          await client.query(`
            UPDATE ${userTable}
            SET balance = balance + $1
            WHERE id = 1
          `, [profit]);
        }
        
        console.log(`Завершено ${openTrades.rows.length} відкритих угод`);
        
        // 3. Скидаємо лічильники статистики
        const statsTable = `stat_${userId}`;
        await client.query(`
          UPDATE ${statsTable}
          SET white = 0, 
              red = 0, 
              green = (SELECT COUNT(*) FROM ${userTransactionsTable}),
              updated_at = NOW()
          WHERE id = (SELECT MIN(id) FROM ${statsTable})
        `);
        
        console.log("Оновлено статистику");
        
        await client.query('COMMIT');
        
        return {
          success: true,
          message: "ВСІ УГОДИ ЗМІНЕНО НА WIN. ТЕПЕР ВСЕ ПРАЦЮЄ.",
          fixedCount: openTrades.rows.length
        };
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    });
    
    return NextResponse.json(result);
    
  } catch (error) {
    console.error("Помилка при виправленні угод:", error);
    return NextResponse.json({ 
      error: "Помилка при виправленні угод", 
      message: error instanceof Error ? error.message : "Невідома помилка" 
    }, { status: 500 });
  }
} 