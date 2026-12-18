<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },

  transaction: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits([
  'close',
  'edit',
])

const dialog = ref(null)

watch(
  [() => props.open, () => props.transaction],
  ([open, transaction]) => {
    if (!dialog.value) return

    if (open && transaction) {
      if (!dialog.value.open) {
        dialog.value.showModal()
      }
    } else if (dialog.value.open) {
      dialog.value.close()
    }
  },
  { flush: 'post' }
)

const transactionType = computed(() =>
  props.transaction?.transaction_type
)

const isExpense = computed(() =>
  transactionType.value === 'expense'
)

const isIncome = computed(() =>
  transactionType.value === 'income'
)

const isTransfer = computed(() =>
  transactionType.value === 'transfer'
)

const typeLabel = computed(() => {
  if (isExpense.value) return 'Expense'
  if (isIncome.value) return 'Income'
  if (isTransfer.value) return 'Transfer'

  return 'Transaction'
})

const categoryName = computed(() => {
  if (isTransfer.value) {
    return 'Account Transfer'
  }

  return props.transaction?.category?.name || 'Other'
})

const categoryIcon = computed(() => {
  if (isTransfer.value) {
    return '⇄'
  }

  return props.transaction?.category?.icon || '•'
})

const statusLabel = computed(() => {
  if (isTransfer.value) {
    return 'Transferred'
  }

  if (isIncome.value) {
    return props.transaction?.paid
      ? 'Received'
      : 'Pending'
  }

  return props.transaction?.paid
    ? 'Paid'
    : 'Unpaid'
})

const amountClass = computed(() => {
  if (isExpense.value) return 'preview-expense'
  if (isIncome.value) return 'preview-income'

  return 'preview-transfer'
})

const formattedAmount = computed(() => {
  const amount = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
  }).format(
    Number(props.transaction?.amount || 0)
  )

  if (isExpense.value) return `−${amount}`
  if (isIncome.value) return `+${amount}`

  return amount
})

function formatDate(date) {
  if (!date) return '—'

  return new Date(
    `${date.slice(0, 10)}T00:00:00`
  ).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

function formatTime(time) {
  if (!time) return '—'

  const normalizedTime = time.slice(0, 8)

  return new Date(
    `2000-01-01T${normalizedTime}`
  ).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

function closePreview() {
  emit('close')
}

function editTransaction() {
  emit('edit', props.transaction)
}
</script>

<template>
  <Teleport to="body">

    <dialog
      ref="dialog"
      class="transaction-preview-dialog"
      aria-label="Transaction Details"
      @cancel.prevent="closePreview"
      @click.self="closePreview"
    >

      <div
        v-if="transaction"
        class="transaction-preview-modal"
      >

        <!-- HEADER -->

        <header class="transaction-preview-header">
          <h2>Transaction Details</h2>

          <button
            type="button"
            class="transaction-preview-close"
            aria-label="Close preview"
            @click="closePreview"
          >
            ×
          </button>
        </header>

        <!-- AMOUNT AND CATEGORY -->

        <div class="transaction-preview-summary">

          <div class="transaction-preview-icon">
            {{ categoryIcon }}
          </div>

          <strong
            class="transaction-preview-amount"
            :class="amountClass"
          >
            {{ formattedAmount }}
          </strong>

          <span class="transaction-preview-category">
            {{ categoryName }}
          </span>

          <small>{{ typeLabel }}</small>

        </div>

        <!-- DETAILS -->

        <div class="transaction-preview-details">

          <!-- REGULAR ACCOUNT -->

          <div
            v-if="!isTransfer"
            class="transaction-preview-row"
          >
            <span>Account</span>

            <strong>
              {{ transaction.account?.name || '—' }}
            </strong>
          </div>

          <!-- TRANSFER ACCOUNTS -->

          <template v-if="isTransfer">

            <div class="transaction-preview-row">
              <span>From Account</span>

              <strong>
                {{ transaction.from_account?.name || '—' }}
              </strong>
            </div>

            <div class="transaction-preview-row">
              <span>To Account</span>

              <strong>
                {{ transaction.to_account?.name || '—' }}
              </strong>
            </div>

          </template>

          <!-- DATE -->

          <div class="transaction-preview-row">
            <span>Date</span>

            <strong>
              {{ formatDate(transaction.transaction_date) }}
            </strong>
          </div>

          <!-- TIME -->

          <div class="transaction-preview-row">
            <span>Time</span>

            <strong>
              {{ formatTime(transaction.transaction_time) }}
            </strong>
          </div>

          <!-- STATUS -->

          <div class="transaction-preview-row">
            <span>Status</span>

            <strong
              :class="
                transaction.paid || isTransfer
                  ? 'preview-status-paid'
                  : 'preview-status-pending'
              "
            >
              {{ statusLabel }}
            </strong>
          </div>

        </div>

        <!-- NOTES -->

        <div
          v-if="transaction.notes"
          class="transaction-preview-notes"
        >
          <span>Notes</span>

          <p>{{ transaction.notes }}</p>
        </div>

        <!-- EDIT BUTTON -->

        <button
          type="button"
          class="transaction-preview-edit"
          @click="editTransaction"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="m16 3 5 5"/>
            <path d="m4 15 12-12 5 5L9 20l-6 1z"/>
          </svg>

          Edit Transaction
        </button>

      </div>

    </dialog>

  </Teleport>
</template>