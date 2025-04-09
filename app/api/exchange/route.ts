import { NextResponse } from "next/server";
import pgPromise from "pg-promise";

// Create a single pgp instance that can be reused
const pgp = pgPromise({ capSQL: true });

// Create a connection function instead of a persistent connection
const getDb = () => {
  return pgp({
    user: "btsetrade",
    password: "btsetrade",
    host: "78.27.236.56", // Consider moving this to environment variables
    port: 5433,
    database: "btsetrade",
  });
};

export async function POST(request: Request) {
    const { userId, fromCurrency, toCurrency, amount, convertedAmount } = await request.json();
    const db = getDb();

    if (!userId || !fromCurrency || !toCurrency || !amount || !convertedAmount) {
        return NextResponse.json({ 
            error: "Отсутствуют обязательные поля. Требуются userId, fromCurrency, toCurrency, amount и convertedAmount" 
        }, { status: 400 });
    }

    console.log("Получен запрос обмена:", { userId, fromCurrency, toCurrency, amount, convertedAmount });

    // Таблица для истории обменов
    const exchangeTableName = pgp.as.name(`exchange_${userId}`);
    console.log(`Используется таблица для истории обменов: ${exchangeTableName}`);
    
    // Таблица балансов
    const balancesTableName = pgp.as.name(`balances_${userId}`);
    console.log(`Используется таблица для балансов: ${balancesTableName}`);

    try {
        // Начинаем транзакцию для обеспечения целостности данных
        return await db.tx(async (t) => {
            // 1. Создаем таблицу обменов, если её нет
            await t.none(
                `CREATE TABLE IF NOT EXISTS ${exchangeTableName} (
                    id SERIAL PRIMARY KEY,
                    from_currency TEXT NOT NULL,
                    to_currency TEXT NOT NULL,
                    from_amount NUMERIC NOT NULL,
                    to_amount NUMERIC NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )`
            );
            console.log(`Таблица ${exchangeTableName} создана или уже существует`);

            // 2. Проверяем существование таблицы балансов
            const tableExists = await t.oneOrNone(
                `SELECT EXISTS (
                    SELECT FROM information_schema.tables 
                    WHERE table_name = $1
                ) as exists`,
                [balancesTableName.toString().toLowerCase()]
            );

            if (!tableExists || !tableExists.exists) {
                // Создаем таблицу балансов только если она не существует
                // Важно: мы не добавляем колонку user_id, так как имя таблицы уже содержит ID пользователя
                await t.none(
                    `CREATE TABLE IF NOT EXISTS ${balancesTableName} (
                        usdt NUMERIC DEFAULT 0,
                        rub NUMERIC DEFAULT 0,
                        btc NUMERIC DEFAULT 0,
                        eth NUMERIC DEFAULT 0
                    )`
                );
                console.log(`Таблица ${balancesTableName} создана`);
            } else {
                console.log(`Таблица ${balancesTableName} уже существует, пропускаем создание`);
            }

            // 5. Получаем текущие балансы пользователя
            const currentBalances = await t.oneOrNone(
                `SELECT * FROM ${balancesTableName} LIMIT 1`
            );

            if (!currentBalances) {
                return NextResponse.json({ 
                    error: "Не удалось получить текущие балансы пользователя" 
                }, { status: 500 });
            }
            
            console.log(`Текущие балансы:`, currentBalances);

            // 6. Конвертация и валидация значений
            const fromAmount = parseFloat(amount);
            const toAmount = parseFloat(convertedAmount);

            if (isNaN(fromAmount) || isNaN(toAmount)) {
                return NextResponse.json({ 
                    error: "Неверный формат суммы" 
                }, { status: 400 });
            }

            // 7. Определяем колонки для обновления (в нижнем регистре)
            const fromCol = fromCurrency.toLowerCase();
            const toCol = toCurrency.toLowerCase();

            // 8. Проверяем достаточность средств
            const fromBalance = parseFloat(currentBalances[fromCol] || '0');
            if (fromBalance < fromAmount) {
                return NextResponse.json({ 
                    error: `Недостаточно средств для обмена. Доступно: ${fromBalance} ${fromCurrency}` 
                }, { status: 400 });
            }

            // 9. Обновляем балансы: вычитаем из одной валюты и добавляем в другую
            await t.none(
                `UPDATE ${balancesTableName} 
                 SET ${pgp.as.name(fromCol)} = ${pgp.as.name(fromCol)} - $1,
                     ${pgp.as.name(toCol)} = COALESCE(${pgp.as.name(toCol)}, 0) + $2`,
                [fromAmount, toAmount]
            );
            console.log(`Балансы обновлены: ${fromAmount} ${fromCurrency} -> ${toAmount} ${toCurrency}`);

            // 10. Записываем историю обмена
            await t.none(
                `INSERT INTO ${exchangeTableName} (from_currency, to_currency, from_amount, to_amount) 
                 VALUES ($1, $2, $3, $4)`,
                [fromCurrency, toCurrency, fromAmount, toAmount]
            );
            console.log("Запись о обмене сохранена в историю");

            // 11. Получаем обновленные балансы
            const updatedBalances = await t.oneOrNone(
                `SELECT * FROM ${balancesTableName} LIMIT 1`
            );

            if (!updatedBalances) {
                return NextResponse.json({ 
                    error: "Не удалось получить обновленные балансы пользователя" 
                }, { status: 500 });
            }

            console.log(`Обновленные балансы:`, updatedBalances);

            // Динамически формируем объект с балансами из всех полей
            const balanceResponse: Record<string, number> = {};
            for (const [key, value] of Object.entries(updatedBalances)) {
                // Пропускаем служебные поля (если есть)
                if (key === 'id' || key === 'user_id') continue;
                // Преобразуем ключ в верхний регистр и добавляем значение
                balanceResponse[key.toUpperCase()] = parseFloat(value as string) || 0;
            }

            return NextResponse.json({
                success: true,
                message: "Обмен успешно выполнен",
                balances: balanceResponse
            });
        });
    } catch (dbError) {
        console.error("Ошибка операции с базой данных:", dbError);
        return NextResponse.json({ 
            error: "Ошибка операции с базой данных: " + (dbError as Error).message 
        }, { status: 500 });
    }
}

export async function GET(request: Request) {
    const url = new URL(request.url);
    const userId = url.searchParams.get('userId');
    const action = url.searchParams.get('action');
    const db = getDb();

    if (!userId) {
        return NextResponse.json({ 
            error: "Отсутствует userId" 
        }, { status: 400 });
    }

    if (action !== 'getBalances') {
        return NextResponse.json({ 
            error: "Неподдерживаемое действие" 
        }, { status: 400 });
    }

    const balancesTableName = pgp.as.name(`balances_${userId}`);

    try {
        // Проверяем существование таблицы
        const tableExists = await db.oneOrNone(
            `SELECT EXISTS (
                SELECT FROM information_schema.tables 
                WHERE table_name = $1
            ) as exists`,
            [balancesTableName.toString().toLowerCase()]
        );

        if (!tableExists || !tableExists.exists) {
            // Создаем таблицу, если она не существует
            // Важно: не добавляем user_id, т.к. id пользователя уже в имени таблицы
            await db.none(
                `CREATE TABLE IF NOT EXISTS ${balancesTableName} (
                    usdt NUMERIC DEFAULT 0,
                    rub NUMERIC DEFAULT 0,
                    btc NUMERIC DEFAULT 0,
                    eth NUMERIC DEFAULT 0
                )`
            );
            
            // Возвращаем нулевые балансы для новой таблицы
            return NextResponse.json({ 
                balances: {
                    USDT: 0,
                    RUB: 0,
                    BTC: 0,
                    ETH: 0
                } 
            });
        }

        // Получаем текущие балансы (первую и единственную строку)
        const balances = await db.oneOrNone(
            `SELECT * FROM ${balancesTableName} LIMIT 1`
        );
        
        if (!balances) {
            // Если таблица существует, но пуста, возвращаем нулевые балансы
            return NextResponse.json({ 
                balances: {
                    USDT: 0,
                    RUB: 0,
                    BTC: 0,
                    ETH: 0
                } 
            });
        }

        // Динамически формируем объект с балансами из всех полей таблицы
        const balanceResponse: Record<string, number> = {};
        
        console.log("Все доступные балансы из базы данных:", balances);
        
        for (const [key, value] of Object.entries(balances)) {
            // Пропускаем служебные поля (если есть)
            if (key === 'id' || key === 'user_id') continue;
            // Преобразуем ключ в верхний регистр и добавляем значение
            balanceResponse[key.toUpperCase()] = parseFloat(value as string) || 0;
        }
        
        console.log("Отправляем клиенту балансы:", balanceResponse);

        return NextResponse.json({ 
            balances: balanceResponse
        });
    } catch (error) {
        console.error("Ошибка при получении балансов:", error);
        return NextResponse.json({ 
            error: "Не удалось получить балансы: " + (error as Error).message 
        }, { status: 500 });
    }
}