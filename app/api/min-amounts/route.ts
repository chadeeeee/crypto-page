import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { cookies } from 'next/headers'

export const currencyColumns = [
  'aave', 'ada', 'apt', 'atom', 'bnb', 'btc', 'byn', 'doge', 'dot', 
  'etc', 'eth', 'fil', 'grt', 'kzt', 'link', 'ltc', 'matic', 'notcoin', 
  'op', 'render', 'rub', 'sol', 'ton', 'trx', 'uni', 'usdc', 'usdt'
]

export type CurrencyMinAmounts = Record<string, number>
export type MinAmountsResponse = { results: CurrencyMinAmounts }

type ColumnInfo = {
  name: string
  type: string
  description: string
}

type TableInfo = {
  name: string
  columns: ColumnInfo[]
  description: string
}

const tableSchemas: Record<string, TableInfo> = {
  'minimaldeposit': {
    name: 'minimaldeposit',
    description: 'Таблица с минимальными суммами для депозита',
    columns: currencyColumns.map(currency => ({
      name: currency,
      type: 'number',
      description: `Минимальная сумма для депозита в валюте ${currency.toUpperCase()}`
    }))
  },
  'minimalexchange': {
    name: 'minimalexchange',
    description: 'Таблица с минимальными суммами для обмена',
    columns: currencyColumns.map(currency => ({
      name: currency,
      type: 'number',
      description: `Минимальная сумма для обмена в валюте ${currency.toUpperCase()}`
    }))
  },
  'minimalwithdraw': {
    name: 'minimalwithdraw',
    description: 'Таблица с минимальными суммами для вывода',
    columns: currencyColumns.map(currency => ({
      name: currency,
      type: 'number',
      description: `Минимальная сумма для вывода в валюте ${currency.toUpperCase()}`
    }))
  }
}

const sqlQueries: Record<string, string> = {
  'minimaldeposit': `SELECT ${currencyColumns.join(', ')} FROM minimaldeposit LIMIT 1`,
  'minimalexchange': `SELECT ${currencyColumns.join(', ')} FROM minimalexchange LIMIT 1`,
  'minimalwithdraw': `SELECT ${currencyColumns.join(', ')} FROM minimalwithdraw LIMIT 1`
}

// Функция для логирования результатов (первоначальная логика)
function logTableResults(tableName: string, results: any): CurrencyMinAmounts {
  // Ожидаем массив с одним объектом: [{ aave: ..., ada: ..., rub: ..., ... }]
  const minAmounts = results && results.length > 0 ? results[0] : null
  
  console.log(`\nRaw Prisma results for ${tableName}:`, results) // Логируем сырой результат
  
  if (!minAmounts || typeof minAmounts !== 'object' || Object.keys(minAmounts).length === 0) {
    console.log(`РЕЗУЛЬТАТ ЗАПРОСА К ${tableName}: Нет данных или неверный формат, используем fallback`)
    return { rub: 100, usdt: 10 } // Fallback defaults
  }

  console.log(`\nРЕЗУЛЬТАТ ЗАПРОСА К ${tableName}:`)
  console.log("Объект с минимальными суммами:", JSON.stringify(minAmounts, null, 2))
  
  const currencyMinAmounts: CurrencyMinAmounts = {}
  
  // Перебираем ожидаемые колонки/валюты
  for (const currency of currencyColumns) {
    // Проверяем, есть ли ключ (название валюты) в полученном объекте
    if (currency in minAmounts && minAmounts[currency] !== null && minAmounts[currency] !== undefined) {
      const value = Number(minAmounts[currency]) // Преобразуем в число
      if (!isNaN(value)) {
          currencyMinAmounts[currency] = value
          console.log(`Loaded ${currency}: ${value}`)
      } else {
           console.warn(`Не удалось преобразовать значение для ${currency} в число:`, minAmounts[currency])
      }
    } else {
       console.log(`Ключ ${currency} отсутствует в результате запроса к ${tableName}`)
    }
  }
  
  // Убедимся, что основные валюты имеют fallback, если они отсутствовали или были нечисловыми
  /* // Убираем fallback временно для диагностики
  if (currencyMinAmounts.rub === undefined) {
      console.log("Добавляем fallback для RUB")
      currencyMinAmounts.rub = 100
  }
  if (currencyMinAmounts.usdt === undefined) {
      console.log("Добавляем fallback для USDT")
      currencyMinAmounts.usdt = 10
  }
  */
  
  console.log(`Final ${tableName} amounts (without fallback):`, currencyMinAmounts) // Добавляем пометку
  return currencyMinAmounts
}

export async function GET(req: NextRequest) {
  console.log("ЗАПРОС К API МИНИМАЛЬНЫХ СУММ")
  
  const sessionId = cookies().get('session-id')?.value || 'не определен'
  const params = req.nextUrl.searchParams
  const type = params.get("type")
  
  console.log(`Сессия: ${sessionId}`)
  console.log(`Тип операции: ${type}`)
  
  let currencyMinAmounts: CurrencyMinAmounts = {}
  
  try {
    let results: any; // Используем any, т.к. формат зависит от mock/real

    if (type === "deposit") {
      console.log("\nЗАПРОС МИНИМАЛЬНЫХ СУММ ДЛЯ ДЕПОЗИТА")
      console.log(`Эквивалентный SQL: ${sqlQueries.minimaldeposit}`); // Log equivalent SQL
      results = await prisma.minimaldeposit.findMany()
      currencyMinAmounts = logTableResults("minimaldeposit", results)
    } 
    else if (type === "exchange") {
      console.log("\nЗАПРОС МИНИМАЛЬНЫХ СУММ ДЛЯ ОБМЕНА")
      console.log(`Эквивалентный SQL: ${sqlQueries.minimalexchange}`); // Log equivalent SQL
      results = await prisma.minimalexchange.findMany()
      currencyMinAmounts = logTableResults("minimalexchange", results)
    } 
    else if (type === "withdrawal") {
      console.log("\nЗАПРОС МИНИМАЛЬНЫХ СУММ ДЛЯ ВЫВОДА")
      console.log(`Эквивалентный SQL: ${sqlQueries.minimalwithdraw}`); // Log equivalent SQL
      results = await prisma.minimalwithdraw.findMany()
      currencyMinAmounts = logTableResults("minimalwithdraw", results)
    } 
    else {
      console.log(`\nНЕИЗВЕСТНЫЙ ТИП ОПЕРАЦИИ: ${type}`)
      return NextResponse.json({ error: "Неизвестный тип операции" }, { status: 400 })
    }
    
    console.log("\nВОЗВРАЩАЕМЫЙ РЕЗУЛЬТАТ:", currencyMinAmounts)
    return NextResponse.json({ results: currencyMinAmounts })
    
  } catch (error) {
    console.error("ОШИБКА ПРИ ЗАПРОСЕ МИНИМАЛЬНЫХ СУММ:", error)
    return NextResponse.json({ error: "Ошибка сервера", results: { rub: 100, usdt: 10 } }, { status: 500 })
  }
}