import { NextResponse } from "next/server";
const CrypoBotAPI = require("crypto-bot-api");

const TOKEN = "328886:AAihIGqb5RXRpiTg7sDyl26lTvPneMZwP1P";
const client = new CrypoBotAPI(TOKEN);

// Обробка POST-запиту для створення інвойсу
export async function POST(req: Request) {
    try {
        const { amount, asset } = await req.json();
        console.log("Received invoice request (raw):", { amount, asset });

        if (!amount || !asset) {
            return NextResponse.json({ error: "Missing required fields (amount or asset)" }, { status: 400 });
        }

        const numericAmount = Number(amount);
        if (isNaN(numericAmount) || numericAmount <= 0) {
            return NextResponse.json({ error: "Invalid amount: must be a positive number" }, { status: 400 });
        }

        console.log("Creating invoice with (normalized):", { amount: numericAmount, asset: asset.toUpperCase() });

        // Створення інвойсу через Crypto Bot API
        const invoice = await client.createInvoice({
            amount: numericAmount,
            asset: asset.toUpperCase(), // Нормалізуємо asset до верхнього регістру
        });

        console.log("Created invoice response (full):", JSON.stringify(invoice, null, 2));

        // Перевірка можливих полів для URL оплати
        if (invoice.botPayUrl) {
            console.log("Found botPayUrl:", invoice.botPayUrl);
        } else if (invoice.payment_url) {
            console.log("Found payment_url:", invoice.payment_url);
        } else if (invoice.url) {
            console.log("Found url:", invoice.url);
        } else if (invoice.paymentLink) {
            console.log("Found paymentLink:", invoice.paymentLink);
        } else if (invoice.invoiceUrl) {
            console.log("Found invoiceUrl:", invoice.invoiceUrl);
        } else {
            throw new Error("Invoice response does not contain any known payment URL fields (botPayUrl, payment_url, url, paymentLink, invoiceUrl)");
        }

        return NextResponse.json(invoice, {
            headers: { "Content-Type": "application/json" },
        });
    } catch (error) {
        console.error("Error creating invoice (detailed):", {
            message: error.message,
            stack: error.stack,
            name: error.name,
        });
        return NextResponse.json(
            { 
                error: "Failed to create invoice: " + (error as Error).message, 
                details: { 
                    stack: error.stack, 
                    name: error.name 
                } 
            },
            { status: 500, headers: { "Content-Type": "application/json" } }
        );
    }
}