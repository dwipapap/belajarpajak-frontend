import type { Ref } from 'vue'
import type { DocumentSignConfirm } from '~/components/DocumentSignModal.vue'
import type { Bp21BulkIssueResult, Bp21Status } from '~/types/api'
import type { BupotModule } from '~/utils/bupot'

interface IssuableSlip {
  id: number
  recipient_name?: string | null
}

// Single + bulk "Terbitkan" for eBupot list pages: opens DocumentSignModal so
// signer_name and kode_otorisasi are always sent to /issue or /bulk-issue.
export function useBupotIssue(
  module: BupotModule,
  label: string,
  selectedIds: Ref<Set<number>>,
  activeStatus: Ref<Bp21Status>,
  refresh: () => Promise<unknown>
) {
  const { apiFetch } = useApi()
  const toast = useToast()

  const signOpen = ref(false)
  const issuing = ref(false)
  const pendingSlip = ref<IssuableSlip | null>(null)
  const pendingBulk = ref(false)

  function issueSlip(slip: IssuableSlip) {
    pendingSlip.value = slip
    pendingBulk.value = false
    signOpen.value = true
  }

  function issueSelected() {
    if (!selectedIds.value.size) return
    pendingSlip.value = null
    pendingBulk.value = true
    signOpen.value = true
  }

  async function confirmSign(payload: DocumentSignConfirm) {
    issuing.value = true
    try {
      if (pendingBulk.value) {
        const ids = [...selectedIds.value]
        if (!ids.length) return
        const result = await apiFetch<Bp21BulkIssueResult>(`/api/v1/${module}/bulk-issue`, {
          method: 'POST',
          body: {
            ids,
            signer_name: payload.signer_name,
            kode_otorisasi: payload.kode_otorisasi
          }
        })
        toast.add({
          title: `${result.issued} ${label} diterbitkan`,
          description: result.failed ? `${result.failed} gagal diterbitkan.` : undefined,
          color: result.failed ? 'warning' : 'success',
          icon: 'i-lucide-send'
        })
      } else if (pendingSlip.value) {
        const target = pendingSlip.value
        await apiFetch(`/api/v1/${module}/${target.id}/issue`, {
          method: 'POST',
          body: {
            signer_name: payload.signer_name,
            kode_otorisasi: payload.kode_otorisasi
          }
        })
        toast.add({
          title: `${label} diterbitkan`,
          description: target.recipient_name
            ? `BPE-SIM dibuat untuk ${target.recipient_name}.`
            : 'BPE-SIM dibuat.',
          color: 'success',
          icon: 'i-lucide-check-circle'
        })
      }
      signOpen.value = false
      pendingSlip.value = null
      pendingBulk.value = false
      activeStatus.value = 'issued'
      await refresh()
    } catch (error) {
      toast.add({
        title: pendingBulk.value ? 'Terbitkan massal gagal' : `Gagal menerbitkan ${label}`,
        description: apiErrorMessage(error),
        color: 'error',
        icon: 'i-lucide-circle-alert'
      })
    } finally {
      issuing.value = false
    }
  }

  return { signOpen, issuing, issueSlip, issueSelected, confirmSign }
}
