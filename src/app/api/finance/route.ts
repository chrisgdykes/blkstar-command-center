import { NextResponse } from 'next/server'
import * as api from '@actual-app/api'
import path from 'path'
import fs from 'fs'

const BUDGET_DIR = path.join(process.cwd(), '.actual-cache')

let initialized = false
let cachedMonth = ''

function getCurrentMonth() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

async function ensureInit() {
  const month = getCurrentMonth()

  if (initialized && cachedMonth === month) return

  // Re-init if month changed (forces fresh data download)
  if (initialized && cachedMonth !== month) {
    try {
      await (api as any).shutdown()
    } catch {}
    initialized = false
  }

  if (!fs.existsSync(BUDGET_DIR)) {
    fs.mkdirSync(BUDGET_DIR, { recursive: true })
  }

  await api.init({
    dataDir: BUDGET_DIR,
    serverURL: process.env.ACTUAL_SERVER_URL!,
    password: process.env.ACTUAL_PASSWORD!,
  })
  await api.downloadBudget(process.env.ACTUAL_BUDGET_ID!)
  initialized = true
  cachedMonth = month
}

export async function GET() {
  try {
    await ensureInit()
    await api.sync()

    const month = getCurrentMonth()
    // Actual's published types are stricter than the data it returns; treat as loose
    const budgetMonth: any = await api.getBudgetMonth(month)
    const accounts: any[] = await api.getAccounts()

    let totalBudgeted = 0
    let totalSpent = 0
    const categories: { name: string; budgeted: number; spent: number; group: string }[] = []

    for (const group of (budgetMonth.categoryGroups as any[])) {
      if (group.hidden) continue
      for (const cat of (group.categories ?? [])) {
        if (cat.hidden) continue
        const budgeted = (Number(cat.budgeted) || 0) / 100
        const spent = Math.abs((Number(cat.spent) || 0) / 100)
        totalBudgeted += budgeted
        totalSpent += spent
        categories.push({
          name: String(cat.name),
          group: String(group.name),
          budgeted,
          spent,
        })
      }
    }

    // Get real balance for each account individually
    const accountSummary = await Promise.all(
      accounts
        .filter((a: any) => !a.closed)
        .map(async (a: any) => {
          const balance = await api.getAccountBalance(a.id)
          return {
            name: a.name,
            type: (a as any).type as string | undefined,
            offBudget: a.offbudget,
            balance: balance / 100,
          }
        })
    )

    const netWorth = accountSummary.reduce((sum, a) => sum + a.balance, 0)

    // Income from income category groups
    const incomeGroups = (budgetMonth.categoryGroups as any[]).filter(
      (g) => g.is_income
    )
    let totalIncome = 0
    for (const group of incomeGroups) {
      for (const cat of (group.categories ?? [])) {
        totalIncome += Math.abs((Number(cat.received) || 0) / 100)
      }
    }

    // Upcoming bills (next 14 days via scheduled transactions)
    let upcomingBills: { name: string; amount: number; date: string }[] = []
    try {
      const today = new Date()
      const twoWeeksOut = new Date(today)
      twoWeeksOut.setDate(today.getDate() + 14)
      const fmt = (d: Date) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const scheduled = await (api as any).getSchedules()
      for (const s of scheduled) {
        if (!s.next_date) continue
        const next = new Date(s.next_date)
        if (next >= today && next <= twoWeeksOut) {
          upcomingBills.push({
            name: s.name || 'Scheduled',
            amount: Math.abs((s.amount ?? 0) / 100),
            date: fmt(next),
          })
        }
      }
      upcomingBills = upcomingBills.sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
      )
    } catch {
      upcomingBills = []
    }

    return NextResponse.json({
      month,
      totalBudgeted,
      totalSpent,
      remaining: totalBudgeted - totalSpent,
      totalIncome,
      categories: categories.sort((a, b) => b.spent - a.spent),
      accounts: accountSummary,
      netWorth,
      upcomingBills,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[finance/summary]', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
