import { ref } from 'vue'

const now = new Date()

const selectedYear = ref(now.getFullYear())
const selectedMonth = ref(now.getMonth() + 1)

export function useSelectedMonth() {
  return {
    selectedYear,
    selectedMonth,
  }
}