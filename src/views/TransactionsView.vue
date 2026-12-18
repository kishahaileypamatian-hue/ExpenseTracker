<script setup>
import {
  computed,
  onActivated,
  ref,
} from 'vue'

import { useSelectedMonth } from '../composables/useSelectedMonth'

import { useRoute, useRouter } from 'vue-router'

import {
  getTransactionsForMonth,
} from '../services/transactionService'

import TransactionModal from '../components/transactions/TransactionModal.vue'
import TransactionPreview from '../components/transactions/TransactionPreview.vue'


const loading = ref(true)
const errorMessage = ref('')

const transactions = ref([])
const searchQuery = ref('')
const selectedType = ref('all')
const selectedAccount = ref('all')
const route = useRoute()
const router = useRouter()
const selectedCategory = ref('all')

const transactionTypes = [
  { value: 'all', label: 'All' },
  { value: 'income', label: 'Income' },
  { value: 'expense', label: 'Expense' },
  { value: 'transfer', label: 'Transfer' },
]
const editingTransaction = ref(null)

const previewTransaction = ref(null)
const transactionPreviewOpen = ref(false)

const transactionModalOpen = ref(false)



const {
  selectedYear,
  selectedMonth,
} = useSelectedMonth()

const monthLabel = computed(() => {
  return new Intl.DateTimeFormat(
    'en-US',
    {
      month: 'long',
      year: 'numeric',
    }
  ).format(
    new Date(
      selectedYear.value,
      selectedMonth.value - 1,
      1
    )
  )
})

const availableAccounts = computed(() => {
  const accounts = new Map()

  for (const transaction of transactions.value) {
    const relatedAccounts = [
      transaction.account,
      transaction.from_account,
      transaction.to_account,
    ]

    for (const account of relatedAccounts) {
      if (account?.id) {
        accounts.set(account.id, account)
      }
    }
  }

  if (
  selectedAccount.value !== 'all' &&
  !accounts.has(selectedAccount.value)
) {
  accounts.set(selectedAccount.value, {
    id: selectedAccount.value,
    name: 'Selected Account',
  })
}

  return [...accounts.values()].sort(
    (a, b) => a.name.localeCompare(b.name)
  )
})

const availableCategories = computed(() => {
  const categories = new Map()

  for (const transaction of transactions.value) {
    const category = transaction.category

    if (category?.id) {
      categories.set(String(category.id), {
        ...category,
        id: String(category.id),
      })
    }
  }

  if (
    selectedCategory.value !== 'all' &&
    !categories.has(selectedCategory.value)
  ) {
    categories.set(selectedCategory.value, {
      id: selectedCategory.value,
      name:
        selectedCategory.value === 'uncategorized'
          ? 'Uncategorized'
          : 'Selected Category',
      type: selectedType.value,
    })
  }

  return [...categories.values()].sort(
    (a, b) => a.name.localeCompare(b.name)
  )
})

const filteredTransactions = computed(() => {
  const query = searchQuery.value
    .trim()
    .toLowerCase()

  return transactions.value.filter((transaction) => {
    const matchesType =
      selectedType.value === 'all' ||
      transaction.transaction_type === selectedType.value

    const accountIds = [
      transaction.account_id,
      transaction.from_account_id,
      transaction.to_account_id,
    ]

    const matchesAccount =
      selectedAccount.value === 'all' ||
      accountIds.includes(selectedAccount.value)

    const matchesCategory =
      selectedCategory.value === 'all' ||
      (
        selectedCategory.value === 'uncategorized'
          ? !transaction.category_id
          : String(transaction.category_id) ===
            String(selectedCategory.value)
      )

    const searchableText = [
      transaction.category?.name,
      transaction.account?.name,
      transaction.from_account?.name,
      transaction.to_account?.name,
      transaction.notes,
      transaction.transaction_type,
      transaction.transaction_date,
      transaction.amount,
      formatCurrency(transaction.amount),
    ]
      .filter(value => value != null)
      .join(' ')
      .toLowerCase()

    const matchesSearch =
      !query || searchableText.includes(query)

    return (
      matchesType &&
      matchesAccount &&
      matchesCategory &&
      matchesSearch
    )
  })
})

const hasActiveFilters = computed(() => {
  return (
    searchQuery.value.trim() !== '' ||
    selectedType.value !== 'all' ||
    selectedAccount.value !== 'all' ||
    selectedCategory.value !== 'all'
  )
})

function clearFilters() {
  searchQuery.value = ''
  selectedType.value = 'all'
  selectedAccount.value = 'all'
  selectedCategory.value = 'all'
}

function selectTransactionType(type) {
  selectedType.value = type
  selectedCategory.value = 'all'
}

const groupedTransactions = computed(() => {
  const groups = {}

  for (const transaction of filteredTransactions.value) {
    const date = transaction.transaction_date

    if (!groups[date]) {
      groups[date] = []
    }

    groups[date].push(transaction)
  }

  return Object.entries(groups)
    .sort(
      ([dateA], [dateB]) =>
        new Date(dateB) - new Date(dateA)
    )
})

function getDailyIncome(dayTransactions) {
  return dayTransactions
    .filter(
      transaction =>
        transaction.transaction_type === 'income' &&
        transaction.paid
    )
    .reduce(
      (total, transaction) =>
        total + Number(transaction.amount || 0),
      0
    )
}

function getDailyExpenses(dayTransactions) {
  return dayTransactions
    .filter(
      transaction =>
        transaction.transaction_type === 'expense' &&
        transaction.paid
    )
    .reduce(
      (total, transaction) =>
        total + Number(transaction.amount || 0),
      0
    )
}

function formatCurrency(amount) {
  return new Intl.NumberFormat(
    'en-PH',
    {
      style: 'currency',
      currency: 'PHP',
      minimumFractionDigits: 2,
    }
  ).format(
    Number(amount ?? 0)
  )
}


function getDayNumber(date) {
  return new Date(
    `${date}T00:00:00`
  ).getDate()
}


function getWeekday(date) {
  return new Intl.DateTimeFormat(
    'en-US',
    {
      weekday: 'long',
    }
  ).format(
    new Date(
      `${date}T00:00:00`
    )
  )
}


function getTransactionTitle(transaction) {
  if (transaction.transaction_type === 'transfer') {
    return 'Transfer'
  }

  return (
    transaction.category?.name ||
    transaction.transaction_type
  )
}


function getTransactionIcon(transaction) {
  if (transaction.transaction_type === 'transfer') {
    return '↔'
  }

  return (
    transaction.category?.icon ||
    '•'
  )
}


function getTransactionSubtitle(transaction) {
  if (transaction.transaction_type === 'transfer') {
    return `${
      transaction.from_account?.name || ''
    } → ${
      transaction.to_account?.name || ''
    }`
  }

  return transaction.account?.name || ''
}


function getAmountClass(transaction) {
  if (transaction.transaction_type === 'income') {
    return 'income'
  }

  if (transaction.transaction_type === 'expense') {
    return 'expense'
  }

  return 'transfer'
}


function getAmountPrefix(transaction) {
  if (transaction.transaction_type === 'income') {
    return '+'
  }

  if (transaction.transaction_type === 'expense') {
    return '-'
  }

  return ''
}


async function loadTransactions() {
  loading.value = true
  errorMessage.value = ''

  try {
    transactions.value =
      await getTransactionsForMonth(
        selectedYear.value,
        selectedMonth.value
      )
  } catch (error) {
    console.error(error)

    errorMessage.value =
      error.message ||
      'Could not load transactions.'
  } finally {
    loading.value = false
  }
}

function openTransactionEditor(transaction) {
  previewTransaction.value = transaction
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
  await loadTransactions()
}

function previousMonth() {
  if (selectedMonth.value === 1) {
    selectedMonth.value = 12
    selectedYear.value -= 1
  } else {
    selectedMonth.value -= 1
  }


loadTransactions()
}


function nextMonth() {
  if (selectedMonth.value === 12) {
    selectedMonth.value = 1
    selectedYear.value += 1
  } else {
    selectedMonth.value += 1
  }


loadTransactions()
}


onActivated(async () => {
  clearFilters()

  const accountFromRoute = route.query.account
  const categoryFromRoute = route.query.category
  const typeFromRoute = route.query.type

  if (typeof accountFromRoute === 'string') {
    selectedAccount.value = accountFromRoute
  }

  if (
    typeof typeFromRoute === 'string' &&
    ['income', 'expense', 'transfer'].includes(typeFromRoute)
  ) {
    selectedType.value = typeFromRoute
  }

  if (typeof categoryFromRoute === 'string') {
    selectedCategory.value = categoryFromRoute
  }

  await loadTransactions()

  if (
    accountFromRoute ||
    categoryFromRoute ||
    typeFromRoute
  ) {
    const query = { ...route.query }

    delete query.account
    delete query.category
    delete query.type

    await router.replace({ query })
  }
})
</script>


<template>
  <section class="tracker-page">

    <!-- MONTH -->

    <header class="month-header">
      <button
        class="month-button"
        type="button"
        @click="previousMonth"
      >
        ‹
      </button>

      <h1>
        {{ monthLabel }}
      </h1>

      <button
        class="month-button"
        type="button"
        @click="nextMonth"
      >
        ›
      </button>
    </header>


    <!-- TITLE -->

    <header class="page-heading">
      <h1>
        Transactions
      </h1>

      <p>
        Your daily activity for this month.
      </p>
    </header>

<!-- SEARCH AND FILTERS -->

<section class="transaction-filters">

  <!-- SEARCH BAR -->

  <div class="transaction-search">
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
    >
      <circle cx="11" cy="11" r="7"/>
      <path d="m20 20-4-4"/>
    </svg>

    <input
      v-model="searchQuery"
      type="search"
      placeholder="Search transactions..."
      aria-label="Search transactions"
    />

    <button
      v-if="searchQuery"
      class="search-clear-button"
      type="button"
      aria-label="Clear search"
      @click="searchQuery = ''"
    >
      ×
    </button>
  </div>

  <!-- TRANSACTION TYPE -->

  <div class="transaction-type-filters">
    <button
      v-for="type in transactionTypes"
      :key="type.value"
      type="button"
      class="transaction-filter-chip"
      :class="{
        active: selectedType === type.value
      }"
      :aria-pressed="selectedType === type.value"
      @click="selectTransactionType(type.value)"
    >
      {{ type.label }}
    </button>
  </div>

  <!-- ACCOUNT AND CATEGORY -->

  <div class="transaction-filter-grid">
    <select
      v-model="selectedAccount"
      class="transaction-filter-select"
      aria-label="Filter by account"
    >
      <option value="all">
        All Accounts
      </option>

      <option
        v-for="account in availableAccounts"
        :key="account.id"
        :value="account.id"
      >
        {{ account.name }}
      </option>
    </select>

    <select
      v-model="selectedCategory"
      class="transaction-filter-select"
      aria-label="Filter by category"
      :disabled="selectedType === 'transfer'"
    >
      <option value="all">
        All Categories
      </option>

      <option
        v-for="category in availableCategories.filter(
          category =>
            selectedType === 'all' ||
            category.type === selectedType
        )"
        :key="category.id"
        :value="category.id"
      >
        {{ category.name }}
      </option>
    </select>
  </div>

  <!-- RESULTS COUNT -->

  <div
    v-if="!loading && !errorMessage"
    class="transaction-filter-summary"
  >
    <span>
      {{ filteredTransactions.length }}
      of {{ transactions.length }}
      transactions
    </span>

    <button
      v-if="hasActiveFilters"
      class="clear-filters-button"
      type="button"
      @click="clearFilters"
    >
      Clear filters
    </button>
  </div>

</section>

    <!-- LOADING -->

    <div
      v-if="loading"
      class="empty-state"
    >
      Loading transactions...
    </div>


    <!-- ERROR -->

    <div
      v-else-if="errorMessage"
      class="empty-state"
    >
      {{ errorMessage }}

      <button
        class="secondary-button manage-retry-button"
        type="button"
        @click="loadTransactions"
      >
        Try Again
      </button>
    </div>


    <!-- EMPTY -->

<div
  v-else-if="!filteredTransactions.length"
  class="empty-state"
>
  {{
    hasActiveFilters
      ? 'No matching transactions.'
      : 'No transactions for this month.'
  }}

  <button
    v-if="hasActiveFilters"
    class="secondary-button manage-retry-button"
    type="button"
    @click="clearFilters"
  >
    Clear Filters
  </button>
</div>


    <!-- TRANSACTIONS -->

    <div v-else>
      <section
        v-for="[date, dayTransactions] in groupedTransactions"
        :key="date"
        class="day-group"
      >
<header class="day-heading">

  <div class="day-heading-date">
    <strong>
      {{ getDayNumber(date) }}
    </strong>

    <span>
      {{ getWeekday(date) }}
    </span>
  </div>

  <div class="day-totals">

    <span
      v-if="getDailyIncome(dayTransactions) > 0"
      class="day-total-income"
    >
      + {{ formatCurrency(
        getDailyIncome(dayTransactions)
      ) }}
    </span>

    <span
      v-if="getDailyExpenses(dayTransactions) > 0"
      class="day-total-expense"
    >
      - {{ formatCurrency(
        getDailyExpenses(dayTransactions)
      ) }}
    </span>

  </div>

</header>


        <div class="daily-transaction-list">
            <article
              v-for="transaction in dayTransactions"
              :key="transaction.id"
              class="transaction-row clickable-transaction"
              role="button"
              tabindex="0"
              @click="openTransactionEditor(transaction)"
              @keydown.enter.prevent="openTransactionEditor(transaction)"
              @keydown.space.prevent="openTransactionEditor(transaction)"
            >
            <div class="transaction-left">
              <div class="transaction-icon">
                {{ getTransactionIcon(transaction) }}
              </div>

              <div class="transaction-info">
                <span class="transaction-name">
                  {{ getTransactionTitle(transaction) }}
                </span>

                <span class="transaction-note">
                  {{ getTransactionSubtitle(transaction) }}
                </span>

                <span
                  v-if="transaction.notes"
                  class="transaction-extra-note"
                >
                  {{ transaction.notes }}
                </span>
              </div>
            </div>


            <div class="transaction-right">
              <span
                class="transaction-amount"
                :class="getAmountClass(transaction)"
              >
                {{ getAmountPrefix(transaction) }}
                {{ formatCurrency(transaction.amount) }}
              </span>

              <span
                v-if="
                  transaction.transaction_type !== 'transfer' &&
                  !transaction.paid
                "
                class="pending-badge"
              >
                Pending
              </span>
            </div>
          </article>
        </div>
      </section>
    </div>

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

<style scoped>
.clickable-transaction {
  cursor: pointer;
  transition: background-color 0.2s ease;
  border-radius: 8px;
}

.clickable-transaction:hover {
  background-color: rgba(255, 255, 255, 0.05);
}

.clickable-transaction:active {
  background-color: rgba(255, 255, 255, 0.09);
}

.clickable-transaction:focus-visible {
  outline: 2px solid #b38add;
  outline-offset: 2px;
}
</style>