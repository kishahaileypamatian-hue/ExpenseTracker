<script setup>
import {
  computed,
  onActivated,
  ref,
} from 'vue'

import { useSelectedMonth } from '../composables/useSelectedMonth'
import TransactionModal from '../components/transactions/TransactionModal.vue'
import TransactionPreview from '../components/transactions/TransactionPreview.vue'

import {
  getTransactionsForMonth,
  getBalanceHistory,
} from '../services/transactionService'

const {
  selectedYear,
  selectedMonth,
} = useSelectedMonth()

const transactions = ref([])
const monthlyHistory = ref([])

const historicalAccounts = ref([])
const historicalTransactions = ref([])

const loading = ref(true)
const errorMessage = ref('')

let requestId = 0

const chartColors = [
  '#d5b5f3',
  '#b58be6',
  '#9568c9',
  '#765297',
  '#e4a8d1',
  '#9e9cda',
  '#8dbfb3',
  '#d7b3a0',
]

const monthLabel = computed(() => {
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
  }).format(
    new Date(
      selectedYear.value,
      selectedMonth.value - 1,
      1
    )
  )
})

function formatCurrency(amount) {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
  }).format(Number(amount ?? 0))
}

function getTotal(records, type) {
  return records
    .filter(transaction =>
      transaction.transaction_type === type &&
      transaction.paid
    )
    .reduce(
      (total, transaction) =>
        total + Number(transaction.amount || 0),
      0
    )
}

const paidExpenses = computed(() => {
  return transactions.value.filter(
    transaction =>
      transaction.transaction_type === 'expense' &&
      transaction.paid
  )
})

const totalIncome = computed(() =>
  getTotal(transactions.value, 'income')
)

const totalExpenses = computed(() =>
  getTotal(transactions.value, 'expense')
)

function toDateKey(date) {
  const year = date.getFullYear()
  const month = String(
    date.getMonth() + 1
  ).padStart(2, '0')

  const day = String(
    date.getDate()
  ).padStart(2, '0')

  return `${year}-${month}-${day}`
}

const monthStart = computed(() =>
  toDateKey(
    new Date(
      selectedYear.value,
      selectedMonth.value - 1,
      1
    )
  )
)

const monthEnd = computed(() =>
  toDateKey(
    new Date(
      selectedYear.value,
      selectedMonth.value,
      1
    )
  )
)

const reconstructedAccounts = computed(() => {
  const accounts = new Map()

  for (const account of historicalAccounts.value) {
    accounts.set(account.id, {
      ...account,
      creationDate: toDateKey(
        new Date(account.created_at)
      ),
      initialBalance: Number(account.balance || 0),
    })
  }

  function adjustBalance(id, amount) {
    const account = accounts.get(id)

    if (account) {
      account.initialBalance += amount
    }
  }

  for (const transaction of historicalTransactions.value) {
    const amount = Number(transaction.amount || 0)

    if (transaction.transaction_type === 'transfer') {
      adjustBalance(transaction.from_account_id, amount)
      adjustBalance(transaction.to_account_id, -amount)
      continue
    }

    if (!transaction.paid) continue

    if (transaction.transaction_type === 'income') {
      adjustBalance(transaction.account_id, -amount)
    }

    if (transaction.transaction_type === 'expense') {
      adjustBalance(transaction.account_id, amount)
    }
  }

  return [...accounts.values()]
})

const previousBalance = computed(() => {
  let balance = reconstructedAccounts.value
    .filter(account =>
      account.creationDate < monthStart.value
    )
    .reduce(
      (total, account) =>
        total + account.initialBalance,
      0
    )

  for (const transaction of historicalTransactions.value) {
    if (
      transaction.transaction_date >= monthStart.value ||
      !transaction.paid
    ) {
      continue
    }

    const amount = Number(transaction.amount || 0)

    if (transaction.transaction_type === 'income') {
      balance += amount
    }

    if (transaction.transaction_type === 'expense') {
      balance -= amount
    }
  }

  return balance
})

const newAccountFunds = computed(() => {
  return reconstructedAccounts.value
    .filter(account =>
      account.creationDate >= monthStart.value &&
      account.creationDate < monthEnd.value
    )
    .reduce(
      (total, account) =>
        total + account.initialBalance,
      0
    )
})

const totalAvailableFunds = computed(() =>
  previousBalance.value +
  totalIncome.value +
  newAccountFunds.value
)

const currentBalance = computed(() =>
  totalAvailableFunds.value -
  totalExpenses.value
)

const remainingFundsRate = computed(() => {
  if (totalAvailableFunds.value <= 0) {
    return null
  }

  return (
    currentBalance.value /
    totalAvailableFunds.value * 100
  )
})

const averageDailySpending = computed(() => {
  const now = new Date()

  const selectedDate = new Date(
    selectedYear.value,
    selectedMonth.value - 1,
    1
  )

  const currentMonth = new Date(
    now.getFullYear(),
    now.getMonth(),
    1
  )

  if (selectedDate > currentMonth) {
    return null
  }

  const isCurrentMonth =
    selectedDate.getTime() === currentMonth.getTime()

  const days = isCurrentMonth
    ? now.getDate()
    : new Date(
        selectedYear.value,
        selectedMonth.value,
        0
      ).getDate()

  return totalExpenses.value / days
})

const categoryBreakdown = computed(() => {
  const totals = new Map()

  for (const transaction of paidExpenses.value) {
    const id = transaction.category_id || 'other'

    if (!totals.has(id)) {
      totals.set(id, {
        id,
        name: transaction.category?.name || 'Other',
        icon: transaction.category?.icon || '•',
        amount: 0,
      })
    }

    totals.get(id).amount +=
      Number(transaction.amount || 0)
  }

  return [...totals.values()]
    .filter(category => category.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .map((category, index) => ({
      ...category,
      color: chartColors[index % chartColors.length],
      percentage: totalExpenses.value
        ? category.amount / totalExpenses.value * 100
        : 0,
    }))
})

const hoveredCategory = ref(null)

const donutCircumference = 2 * Math.PI * 42

const donutSegments = computed(() => {
  let offset = 0

  return categoryBreakdown.value.map(category => {
    const length =
      category.percentage / 100 *
      donutCircumference

    const segment = {
      ...category,
      length,
      offset: -offset,
    }

    offset += length

    return segment
  })
})

const highestCategory = computed(() =>
  categoryBreakdown.value[0]?.name || '—'
)

const largestExpense = computed(() => {
  return paidExpenses.value.reduce(
    (largest, transaction) => {
      if (
        !largest ||
        Number(transaction.amount) > Number(largest.amount)
      ) {
        return transaction
      }

      return largest
    },
    null
  )
})

const editingTransaction = ref(null)
const transactionModalOpen = ref(false)

const previewTransaction = ref(null)
const transactionPreviewOpen = ref(false)

function openLargestExpense() {
  if (!largestExpense.value) {
    return
  }

  previewTransaction.value = largestExpense.value
  transactionPreviewOpen.value = true
}

function closeTransactionPreview() {
  transactionPreviewOpen.value = false
  previewTransaction.value = null
}

function editPreviewTransaction(transaction) {
  editingTransaction.value = transaction

  closeTransactionPreview()

  transactionModalOpen.value = true
}

function closeTransactionModal() {
  transactionModalOpen.value = false
  editingTransaction.value = null
}

async function handleTransactionUpdated() {
  closeTransactionModal()

  await loadAnalytics()
}

const chartMaximum = computed(() => {
  return Math.max(
    1,
    ...monthlyHistory.value.flatMap(
      month => [month.income, month.expenses]
    )
  )
})

function getBarHeight(amount) {
  return `${amount / chartMaximum.value * 100}%`
}

async function loadAnalytics() {
  const currentRequest = ++requestId

  loading.value = true
  errorMessage.value = ''

  const periods = Array.from(
    { length: 6 },
    (_, index) => {
      const date = new Date(
        selectedYear.value,
        selectedMonth.value - 1 - (5 - index),
        1
      )

      return {
        year: date.getFullYear(),
        month: date.getMonth() + 1,
        label: date.toLocaleDateString('en-US', {
          month: 'short',
        }),
      }
    }
  )

  try {
    const results = await Promise.all(
      periods.map(async period => {
        const records = await getTransactionsForMonth(
          period.year,
          period.month
        )

        return {
          ...period,
          records,
          income: getTotal(records, 'income'),
          expenses: getTotal(records, 'expense'),
        }
      })
    )

    if (currentRequest !== requestId) {
      return
    }

    const balanceHistory = await getBalanceHistory()

    if (currentRequest !== requestId) {
    return
    }

    historicalAccounts.value = balanceHistory.accounts
    historicalTransactions.value = balanceHistory.transactions

    monthlyHistory.value = results
    transactions.value = results[5].records

  } catch (error) {
    if (currentRequest === requestId) {
      console.error(error)

      errorMessage.value =
        error.message || 'Could not load analytics.'
    }
  } finally {
    if (currentRequest === requestId) {
      loading.value = false
    }
  }
}

function changeMonth(offset) {
  const date = new Date(
    selectedYear.value,
    selectedMonth.value - 1 + offset,
    1
  )

  selectedYear.value = date.getFullYear()
  selectedMonth.value = date.getMonth() + 1

  loadAnalytics()
}

onActivated(() => {
  loadAnalytics()
})
</script>

<template>
  <section class="tracker-page analytics-page">

    <!-- MONTH SELECTOR -->

    <header class="month-header">
      <button
        class="month-button"
        type="button"
        aria-label="Previous month"
        @click="changeMonth(-1)"
      >
        ‹
      </button>

      <h1>{{ monthLabel }}</h1>

      <button
        class="month-button"
        type="button"
        aria-label="Next month"
        @click="changeMonth(1)"
      >
        ›
      </button>
    </header>

    <header class="page-heading">
      <h1>Analytics</h1>

      <p>Understand your financial habits.</p>
    </header>

    <div v-if="loading" class="empty-state">
      Loading analytics...
    </div>

    <div v-else-if="errorMessage" class="empty-state">
      {{ errorMessage }}

      <button
        class="secondary-button manage-retry-button"
        type="button"
        @click="loadAnalytics"
      >
        Try Again
      </button>
    </div>

    <template v-else>

      <!-- SUMMARY -->

<!-- SUMMARY -->

        <div class="analytics-summary-grid">

        <article class="analytics-summary-card">
            <span>Previous Balance</span>

            <strong class="analytics-purple">
            {{ formatCurrency(previousBalance) }}
            </strong>
        </article>

        <article class="analytics-summary-card">
            <span>Total Income</span>

            <strong class="analytics-income">
            {{ formatCurrency(totalIncome) }}
            </strong>
        </article>

        <article
            v-if="Math.abs(newAccountFunds) >= 0.005"
            class="analytics-summary-card analytics-full-width"
        >
            <span>New Account Funds</span>

            <strong class="analytics-purple">
            {{ formatCurrency(newAccountFunds) }}
            </strong>
        </article>

        <article class="analytics-summary-card">
            <span>Total Available Funds</span>

            <strong class="analytics-purple">
            {{ formatCurrency(totalAvailableFunds) }}
            </strong>
        </article>

        <article class="analytics-summary-card">
            <span>Total Expenses</span>

            <strong class="analytics-expense">
            {{ formatCurrency(totalExpenses) }}
            </strong>
        </article>

        <article class="analytics-summary-card">
            <span>Current Balance</span>

            <strong
            :class="
                currentBalance < 0
                ? 'analytics-expense'
                : 'analytics-purple'
            "
            >
            {{ formatCurrency(currentBalance) }}
            </strong>
        </article>

        <article class="analytics-summary-card">
            <span>Remaining Funds (%)</span>

            <strong
            :class="
                remainingFundsRate !== null &&
                remainingFundsRate < 0
                ? 'analytics-expense'
                : 'analytics-purple'
            "
            >
            {{
                remainingFundsRate === null
                ? '—'
                : `${remainingFundsRate.toFixed(1)}%`
            }}
            </strong>
        </article>

        </div>

      <!-- SPENDING BREAKDOWN -->

      <section class="analytics-section">
        <h2 class="section-title">
          Spending Breakdown
        </h2>

        <div
          v-if="categoryBreakdown.length"
          class="analytics-panel analytics-breakdown"
        >
<div class="analytics-donut-wrapper">

  <svg
    class="analytics-donut-svg"
    viewBox="0 0 100 100"
    aria-label="Expense breakdown by category"
  >
    <circle
      v-for="segment in donutSegments"
      :key="segment.id"
      class="analytics-donut-segment"
      cx="50"
      cy="50"
      r="42"
      fill="none"
      stroke-width="12"
      :stroke="segment.color"
      :stroke-dasharray="`
        ${segment.length}
        ${donutCircumference - segment.length}
      `"
      :stroke-dashoffset="segment.offset"
      transform="rotate(-90 50 50)"
      :class="{
        'segment-dimmed':
          hoveredCategory &&
          hoveredCategory.id !== segment.id
      }"
      tabindex="0"
      :aria-label="`${segment.name}: ${formatCurrency(segment.amount)}`"
      @mouseenter="hoveredCategory = segment"
      @mouseleave="hoveredCategory = null"
      @focus="hoveredCategory = segment"
      @blur="hoveredCategory = null"
      @click="hoveredCategory = segment"
    />
  </svg>

            <div class="analytics-donut-label">
                <span>Total Spent</span>

                <strong>
                {{ formatCurrency(totalExpenses) }}
                </strong>
            </div>

            <div
                v-if="hoveredCategory"
                class="analytics-donut-tooltip"
            >
                <span>
                {{ hoveredCategory.name }}
                </span>

                <strong>
                {{ formatCurrency(hoveredCategory.amount) }}
                </strong>
            </div>

            </div>

          <div class="analytics-legend">
            <div
              v-for="category in categoryBreakdown"
              :key="category.id"
              class="analytics-legend-row"
            >
              <span
                class="analytics-color-dot"
                :style="{ background: category.color }"
              />

              <div class="analytics-category-info">
                <span>
                  {{ category.icon }}
                  {{ category.name }}
                </span>

                <small>
                  {{ formatCurrency(category.amount) }}
                </small>
              </div>

              <strong>
                {{ category.percentage.toFixed(1) }}%
              </strong>
            </div>
          </div>
        </div>

        <div v-else class="analytics-panel empty-state">
          No paid expenses for this month.
        </div>
      </section>

      <!-- SIX-MONTH COMPARISON -->

      <section class="analytics-section">
        <h2 class="section-title">
          Income vs. Expenses
        </h2>

        <div class="analytics-panel">

          <div class="analytics-chart-legend">
            <span>
              <i class="analytics-income-dot" />
              Income
            </span>

            <span>
              <i class="analytics-expense-dot" />
              Expenses
            </span>
          </div>

 <div class="analytics-bar-chart">

  <div
    v-for="month in monthlyHistory"
    :key="`${month.year}-${month.month}`"
    class="analytics-bar-group"
  >
    <div class="analytics-bars">

      <!-- INCOME BAR -->

      <div
        class="analytics-bar income-bar"
        :style="{
          height: getBarHeight(month.income)
        }"
        tabindex="0"
        role="img"
        :aria-label="`${month.label} income: ${formatCurrency(month.income)}`"
      >
        <span class="analytics-bar-tooltip">
          {{ formatCurrency(month.income) }}
        </span>
      </div>

      <!-- EXPENSE BAR -->

      <div
        class="analytics-bar expense-bar"
        :style="{
          height: getBarHeight(month.expenses)
        }"
        tabindex="0"
        role="img"
        :aria-label="`${month.label} expenses: ${formatCurrency(month.expenses)}`"
      >
        <span class="analytics-bar-tooltip">
          {{ formatCurrency(month.expenses) }}
        </span>
      </div>

    </div>

    <span>{{ month.label }}</span>

  </div>

</div>

          <p class="analytics-chart-caption">
            Last six months ending {{ monthLabel }}
          </p>

        </div>
      </section>

      <!-- INSIGHTS -->

      <section class="analytics-section">
        <h2 class="section-title">
          Spending Insights
        </h2>

        <div class="analytics-panel">


            <div class="analytics-insight-row">
            <span>Average Daily Spending</span>

            <strong>
                {{
                averageDailySpending === null
                    ? '—'
                    : formatCurrency(averageDailySpending)
                }}
            </strong>
            </div>
            
          <div class="analytics-insight-row">
            <span>Highest Spending Category</span>

            <strong>{{ highestCategory }}</strong>
          </div>

          <div class="analytics-insight-row">
            <span>Paid Expense Transactions for this Month</span>

            <strong>{{ paidExpenses.length }}</strong>
          </div>


<div class="analytics-insight-row largest-expense-row">

  <div class="largest-expense-info">

    <span>Largest Expense</span>

    <template v-if="largestExpense">

      <div class="largest-expense-category">
        {{ largestExpense.category?.icon || '•' }}
        {{ largestExpense.category?.name || 'Other' }}
      </div>

      <small
        v-if="largestExpense.notes"
        class="largest-expense-notes"
      >
        {{ largestExpense.notes }}
      </small>

    </template>

  </div>

  <div class="largest-expense-details">

    <strong>
      {{ formatCurrency(largestExpense?.amount || 0) }}
    </strong>

    <button
      v-if="largestExpense"
      class="view-transaction-button"
      type="button"
      @click="openLargestExpense"
    >
      View Transaction

      <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="m9 18 6-6-6-6"/>
      </svg>

    </button>

  </div>

</div>


        </div>
      </section>

    </template>

    <TransactionPreview
    :open="transactionPreviewOpen"
    :transaction="previewTransaction"
    @close="closeTransactionPreview"
    @edit="editPreviewTransaction"
    />

    <TransactionModal
      :open="transactionModalOpen"
      :transaction="editingTransaction"
      @close="closeTransactionModal"
      @created="handleTransactionUpdated"
      @deleted="handleTransactionUpdated"
    />

    

  </section>
</template>