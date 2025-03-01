import { NextResponse } from "next/server";
import pgPromise from "pg-promise";

const pgp = pgPromise({ capSQL: true });

const db = pgp({
    user: "postgres",
    password: "postgres",
    host: "78.27.236.56",
    port: 5432,
    database: "postgres",
});

export async function POST(request: Request) {
    const { userId, currency, amount_usdt, direction } = await request.json();

    if (!userId || !currency || !amount_usdt || !direction) {
        return NextResponse.json({ 
            error: "Отсутствуют обязательные поля. Требуются userId, currency, amount_usdt и direction" 
        }, { status: 400 });
    }

    console.log("Получен запрос обмена:", { userId, currency, amount_usdt, direction });

    const exchangeTableName = pgp.as.name(`exchange_${userId}`);
    console.log(`Используется таблица: ${exchangeTableName}`);

    try {
        await db.connect();
        console.log("Успешное подключение к базе данных");
    } catch (connError) {
        console.error("Ошибка подключения к базе данных:", connError);
        return NextResponse.json({ 
            error: "Не удалось подключиться к базе данных: " + (connError as Error).message 
        }, { status: 500 });
    }

    try {
        // Спроба створити таблицю, якщо її немає
        await db.none(
            `CREATE TABLE IF NOT EXISTS ${exchangeTableName} (
                currency TEXT NOT NULL,
                amount NUMERIC NOT NULL,
                direction TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )`
        );
        console.log(`Таблица ${exchangeTableName} создана или уже существует`);

        // Очищення та конвертація amount_usdt у число
        const cleanedAmount = Number(amount_usdt);
        if (isNaN(cleanedAmount)) {
            return NextResponse.json({ 
                error: "Неверный формат суммы" 
            }, { status: 400 });
        }

        // Вставка даних у таблицю
        await db.none(
            `INSERT INTO ${exchangeTableName} (currency, amount, direction) 
             VALUES ($1, $2, $3)`,
            [currency, cleanedAmount, direction]
        );
        console.log("Данные обмена успешно вставлены в таблицу exchange");

        // Перевірка вставлених даних
        const result = await db.any(
            `SELECT * FROM ${exchangeTableName} 
             WHERE currency = $1 AND amount = $2 AND direction = $3
             ORDER BY created_at DESC LIMIT 1`,
            [currency, cleanedAmount, direction]
        );
        console.log("Проверка вставленных данных:", result);

        return NextResponse.json({
            success: true,
            message: "Обмен успешно сохранен в таблицу exchange"
        });
    } catch (dbError) {
        console.error("Ошибка операции с базой данных:", dbError);
        return NextResponse.json({ 
            error: "Ошибка операции с базой данных: " + (dbError as Error).message 
        }, { status: 500 });
    } finally {
        try {
            await db.$pool.end();
            console.log("Подключение к базе данных закрыто");
        } catch (closeError) {
            console.error("Ошибка закрытия подключения к базе данных:", closeError);
        }
    }
}

export async function GET(request: Request) {
    const url = new URL(request.url)
    const userId = url.searchParams.get('userId')
    const action = url.searchParams.get('action')

    if (!userId) {
        return NextResponse.json({ 
            error: "Отсутствует userId" 
        }, { status: 400 })
    }

    if (action !== 'getBalances') {
        return NextResponse.json({ 
            error: "Неподдерживаемое действие" 
        }, { status: 400 })
    }

    const exchangeTableName = pgp.as.name(`exchange_${userId}`)

    try {
        await db.connect()
        console.log("Успешное подключение к базе данных")

        // Спроба створити таблицю, якщо її немає
        await db.none(
            `CREATE TABLE IF NOT EXISTS ${exchangeTableName} (
                currency TEXT NOT NULL,
                amount NUMERIC NOT NULL,
                direction TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )`
        );

        const result = await db.any(
            `SELECT currency, SUM(amount) as total 
             FROM ${exchangeTableName} 
             GROUP BY currency`
        )

        const balances = {
            BTC: 0,
            '₽': 0
        }

        result.forEach((row: any) => {
            if (row.currency === 'BTC') balances.BTC = parseFloat(row.total) || 0
            if (row.currency === '₽') balances['₽'] = parseFloat(row.total) || 0
        })

        console.log("Балансы пользователя:", balances);

        return NextResponse.json({ balances })
    } catch (error) {
        console.error("Ошибка при получении балансов:", error);
        return NextResponse.json({ 
            error: "Не удалось получить балансы: " + (error as Error).message 
        }, { status: 500 });
    } finally {
        try {
            await db.$pool.end()
            console.log("Подключение к базе данных закрыто")
        } catch (closeError) {
            console.error("Ошибка закрытия подключения к базе данных:", closeError)
        }
    }
}