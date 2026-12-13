// Market Watch configuration.
//
// MY_STOCKS is the list that rotates three at a time in the Market Watch
// panel. Edit it to your own tickers. Prices below are DEMO numbers until a
// live data source is connected (the panel is labelled DEMO while this is so).

export interface Quote {
  symbol: string
  name: string
  price: number
  change: number
  changePct: number
  /** Recent prices, oldest first, used to draw the trend line. */
  spark: number[]
}

/** Your stocks, shown three at a time. Replace with your own tickers. */
export const MY_STOCKS: string[] = ['NVDA', 'AAPL', 'MSFT', 'TSLA', 'GOOG', 'AMZN']

/** Seconds each group of three stays on screen (only used when there are more than three). */
export const ROTATE_SECONDS = 6

const q = (symbol: string, name: string, price: number, change: number, spark: number[]): Quote => ({
  symbol,
  name,
  price,
  change,
  changePct: Number(((change / (price - change)) * 100).toFixed(2)),
  spark,
})

// DEMO data. Stocks not in this table fall back to a flat placeholder card.
export const DEMO_STOCKS: Record<string, Quote> = {
  NVDA: q('NVDA', 'NVIDIA Corporation', 183.38, 3.79, [150, 162, 158, 171, 166, 178, 172, 181, 176, 183]),
  AAPL: q('AAPL', 'Apple Inc.', 280.7, -3.45, [288, 286, 287, 283, 284, 280, 282, 279, 281, 280.7]),
  MSFT: q('MSFT', 'Microsoft Corp.', 431.2, 3.84, [421, 424, 423, 427, 425, 429, 428, 431, 430, 431.2]),
  TSLA: q('TSLA', 'Tesla, Inc.', 214.62, -2.83, [222, 220, 221, 217, 218, 215, 216, 213, 214, 214.62]),
  GOOG: q('GOOG', 'Alphabet Inc.', 142.18, -1.0, [145, 144, 145, 143, 144, 142, 143, 141, 142, 142.18]),
  AMZN: q('AMZN', 'Amazon.com, Inc.', 198.05, 2.75, [190, 192, 191, 194, 193, 196, 195, 197, 196, 198.05]),
}

/** Always shown on the scrolling ticker, ahead of your stocks. */
export const DEMO_INDICES: Quote[] = [
  q('S&P 500', 'S&P 500', 6012.4, 25.1, []),
  q('NASDAQ', 'Nasdaq Composite', 19880.15, 152.4, []),
  q('DOW', 'Dow Jones', 44120.6, -52.9, []),
  q('BTC', 'Bitcoin', 97450, 1770, []),
]

export function demoQuote(symbol: string): Quote {
  return DEMO_STOCKS[symbol] ?? q(symbol, symbol, 100, 0, [100, 100, 100, 100, 100, 100])
}
