export async function POST(request: Request) {
  try {
    const { userId } = await request.json();
    
    if (!userId) {
      return NextResponse.json({ error: "userId обов'язковий" }, { status: 400 });
    }
    
    const result = await executeQuery(async (client) => {
      const userTransactionsTable = `transactions_${userId}`;
      
      // Перевірка існування таблиці
      const tableExists = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = $1
        )
      `, [userTransactionsTable.toLowerCase()]);
      
      if (!tableExists.rows[0].exists) {
        return { error: `Таблиця ${userTransactionsTable} не існує` };
      }
      
      // Змінюємо тип колонок з TEXT на NUMERIC
      await client.query(`
        ALTER TABLE ${userTransactionsTable}
        ALTER COLUMN amount TYPE NUMERIC USING amount::numeric,
        ALTER COLUMN profit_loss TYPE NUMERIC USING profit_loss::numeric
      `);
      
      return {
        success: true,
        message: "Схему таблиці оновлено"
      };
    });
    
    return NextResponse.json(result);
  } catch (error) {
    console.error("Помилка при оновленні схеми таблиці:", error);
    return NextResponse.json({
      error: "Помилка бази даних",
      message: error instanceof Error ? error.message : "Невідома помилка"
    }, { status: 500 });
  }
} 