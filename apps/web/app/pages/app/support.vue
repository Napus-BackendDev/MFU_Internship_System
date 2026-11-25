<script setup lang="ts">
const { t } = useI18n()
definePageMeta({ layout: 'app', middleware: 'auth' })

const faqs = [
  {
    label: t('support.howDoTheGeneralAndSpecialized'),
    content: t('support.theGeneralSectionIsSharedEvery')
  },
  {
    label: t('support.howDoIChangeASchool'),
    content: t('support.openSchoolsAndProgramsInThe')
  },
  {
    label: t('support.howDoExternalEvaluatorsSignIn'),
    content: t('support.staffEmailTheEvaluatorAnInvitation')
  },
  {
    label: t('support.whenCanAnInternshipTranscriptBe'),
    content: t('support.whenTheEvaluatorOrAdvisorCompletes')
  }
]

const toast = useToast()
const auth = useAuthStore()

const categoryLabels: Record<string, string> = {
  general: t('support.generalQuestion'),
  evaluation: t('support.evaluationOrFormProblem'),
  account: t('support.signInOrAccessProblem'),
  bug: t('support.reportASystemBug')
}

const feedback = reactive({
  category: 'general',
  subject: '',
  message: '',
  submitting: false
})

const isSuccessModalOpen = ref(false)
const sentDetails = ref({
  category: '',
  subject: '',
  body: '',
  mailtoUrl: '',
  gmailUrl: ''
})

const handleSubmitFeedback = () => {
  if (!feedback.subject.trim() || !feedback.message.trim()) {
    toast.add({
      title: t('support.pleaseFillInAllFields'),
      description: t('support.pleaseEnterASubjectAndDetails'),
      color: 'warning'
    })
    return
  }

  const targetEmail = 'Napus.dev@gmail.com'
  const categoryLabel =
    categoryLabels[feedback.category] || t('support.general')
  const senderName = auth.actor?.displayName || t('support.systemUser')
  const senderEmail = auth.actor?.email || t('support.noEmailGiven')
  const senderRoles = auth.actor?.roles?.join(', ') || t('support.general')
  const nowStr = new Date().toLocaleString('th-TH', {
    timeZone: 'Asia/Bangkok'
  })

  const mailSubject = `[MFU Internship - ${categoryLabel}] ${feedback.subject.trim()}`
  const mailBody = `เรียน ทีมงานพัฒนาและสนับสนุนระบบ (Napus.dev),

หมวดหมู่: ${categoryLabel}
ผู้ส่ง: ${senderName} (${senderEmail})
บทบาท: ${senderRoles}
วันที่แจ้ง: ${nowStr}

--------------------------------------------------
หัวข้อเรื่อง: ${feedback.subject.trim()}
รายละเอียดข้อความ:
${feedback.message.trim()}
--------------------------------------------------
ส่งจาก: ระบบ MFU Internship Transcript System (Support Portal)`

  const encodedSubject = encodeURIComponent(mailSubject)
  const encodedBody = encodeURIComponent(mailBody)
  const mailtoUrl = `mailto:${targetEmail}?subject=${encodedSubject}&body=${encodedBody}`
  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${targetEmail}&su=${encodedSubject}&body=${encodedBody}`

  sentDetails.value = {
    category: categoryLabel,
    subject: mailSubject,
    body: mailBody,
    mailtoUrl,
    gmailUrl
  }

  if (import.meta.client) {
    window.location.href = mailtoUrl
  }

  isSuccessModalOpen.value = true

  toast.add({
    title: t('support.preparingAMessageToNapusDev'),
    description: t('support.theMessageWasCreatedAndYour'),
    color: 'success'
  })
}

const copyMessage = async () => {
  if (import.meta.client && navigator?.clipboard) {
    await navigator.clipboard.writeText(sentDetails.value.body)
    toast.add({
      title: t('support.messageCopied'),
      description: t('support.theMessageWasCopiedToThe'),
      color: 'success'
    })
  }
}

const handleFinish = () => {
  feedback.subject = ''
  feedback.message = ''
  feedback.category = 'general'
  isSuccessModalOpen.value = false
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <header
      class="flex flex-wrap items-end justify-between gap-4 border-b border-default pb-6"
    >
      <div>
        <p class="mfu-eyebrow">{{ $t('support.userSupport') }}</p>
        <h1 class="mt-2 text-3xl font-bold text-highlighted">
          {{ $t('support.helpAndSupportCentre') }}
        </h1>
        <p class="mt-1 text-sm text-muted">
          {{ $t('support.userGuidesFrequentlyAskedQuestionsAnd') }}
        </p>
      </div>
      <div class="flex items-center gap-2">
        <UButton
          color="neutral"
          icon="i-lucide-arrow-left"
          :label="$t('support.backToHome')"
          :to="$localePath('/app')"
          variant="outline"
        />
      </div>
    </header>

    <!-- Quick Contact Cards -->
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <UCard>
        <div class="flex items-start gap-3">
          <div
            class="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
          >
            <UIcon class="size-5" name="i-lucide-mail" />
          </div>
          <div>
            <h3 class="text-sm font-bold text-highlighted">
              {{ $t('support.contactEmail') }}
            </h3>
            <p class="mt-1 text-xs text-muted">
              {{ $t('support.contactTheInternshipOffice') }}
            </p>
            <a
              class="mt-2 block text-sm font-semibold text-primary hover:underline"
              href="mailto:internship@mfu.ac.th"
            >
              internship@mfu.ac.th
            </a>
          </div>
        </div>
      </UCard>

      <UCard>
        <div class="flex items-start gap-3">
          <div
            class="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary/10 text-secondary"
          >
            <UIcon class="size-5" name="i-lucide-phone" />
          </div>
          <div>
            <h3 class="text-sm font-bold text-highlighted">
              {{ $t('support.phone') }}
            </h3>
            <p class="mt-1 text-xs text-muted">
              {{ $t('support.officeHours08301630') }}
            </p>
            <p class="mt-2 text-sm font-semibold text-highlighted">
              {{ $t('support.n053916000Ext1234') }}
            </p>
          </div>
        </div>
      </UCard>

      <UCard>
        <div class="flex items-start gap-3">
          <div
            class="grid size-10 shrink-0 place-items-center rounded-lg bg-info/10 text-info"
          >
            <UIcon class="size-5" name="i-lucide-building-2" />
          </div>
          <div>
            <h3 class="text-sm font-bold text-highlighted">
              {{ $t('support.location') }}
            </h3>
            <p class="mt-1 text-xs text-muted">
              {{ $t('support.internshipAndCooperativeEducationCenter') }}
            </p>
            <p class="mt-2 text-sm font-medium text-muted">
              {{ $t('support.buildingD1MaeFahLuangUniversity') }}
            </p>
          </div>
        </div>
      </UCard>
    </div>

    <!-- Main Content: FAQs + Contact Form -->
    <div class="grid grid-cols-1 gap-8 lg:grid-cols-12">
      <!-- FAQ Section -->
      <div class="space-y-6 lg:col-span-7">
        <div>
          <h2 class="text-xl font-bold text-highlighted">
            {{ $t('support.frequentlyAskedQuestions') }}
          </h2>
          <p class="mt-1 text-xs text-muted">
            {{ $t('support.answersToCommonQuestionsAboutEvaluation') }}
          </p>
        </div>

        <div class="space-y-3">
          <div
            v-for="(item, idx) in faqs"
            :key="idx"
            class="rounded-xl border border-default bg-default p-4 shadow-2xs transition-colors"
          >
            <div class="flex items-start gap-3">
              <span
                class="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary"
              >
                Q
              </span>
              <div class="flex-1">
                <h3 class="text-sm font-bold text-highlighted leading-snug">
                  {{ item.label }}
                </h3>
                <p class="mt-2 text-xs text-muted leading-relaxed">
                  {{ item.content }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Submit Support Request Form -->
      <div class="space-y-6 lg:col-span-5">
        <div>
          <h2 class="text-xl font-bold text-highlighted">
            {{ $t('support.askAQuestionReportAProblem') }}
          </h2>
          <p class="mt-1 text-xs text-muted">
            {{ $t('support.fillInTheFormBelowAnd') }}
          </p>
        </div>

        <UCard>
          <form class="space-y-4" @submit.prevent="handleSubmitFeedback">
            <UAlert
              color="info"
              icon="i-lucide-mail"
              :title="$t('support.sendAQuestionOrReportA')"
              :description="$t('support.whenYouSendTheMessageIs')"
            />
            <div>
              <label class="block text-xs font-semibold text-highlighted mb-1">
                {{ $t('support.category') }}
              </label>
              <select
                v-model="feedback.category"
                class="w-full rounded-md border border-default bg-default px-3 py-2 text-sm text-highlighted focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="general">
                  {{ $t('support.generalQuestion') }}
                </option>
                <option value="evaluation">
                  {{ $t('support.evaluationOrFormProblem') }}
                </option>
                <option value="account">
                  {{ $t('support.signInOrAccessProblem') }}
                </option>
                <option value="bug">
                  {{ $t('support.reportASystemBug') }}
                </option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-semibold text-highlighted mb-1">
                {{ $t('support.subject') }} <span class="text-error">*</span>
              </label>
              <UInput
                v-model="feedback.subject"
                class="w-full"
                :ui="{ root: 'w-full', base: 'w-full' }"
                :placeholder="$t('support.enterASubject')"
                size="md"
              />
            </div>

            <div>
              <label class="block text-xs font-semibold text-highlighted mb-1">
                {{ $t('support.details') }} <span class="text-error">*</span>
              </label>
              <textarea
                v-model="feedback.message"
                class="form-textarea w-full text-sm"
                :placeholder="$t('support.describeTheProblemOrQuestion')"
                rows="4"
              />
            </div>

            <UButton
              block
              color="primary"
              icon="i-lucide-send"
              :label="$t('support.sendToSupport')"
              type="submit"
            />
          </form>
        </UCard>
      </div>
    </div>

    <!-- Success / Email Dispatch Modal -->
    <UModal
      v-model:open="isSuccessModalOpen"
      :title="$t('support.sendAMessageToSystemSupport')"
      :ui="{ content: 'sm:max-w-xl w-full' }"
    >
      <template #body>
        <div class="space-y-4">
          <div
            class="rounded-lg border border-default bg-muted/20 p-3 space-y-2 text-xs"
          >
            <div class="flex items-center justify-between">
              <span class="font-semibold text-highlighted">{{
                $t('support.to')
              }}</span>
              <span class="font-mono text-primary font-semibold"
                >Napus.dev@gmail.com</span
              >
            </div>
            <div class="flex items-center justify-between">
              <span class="font-semibold text-highlighted">{{
                $t('support.category2')
              }}</span>
              <span class="text-muted">{{ sentDetails.category }}</span>
            </div>
            <div>
              <span class="font-semibold text-highlighted">{{
                $t('support.subject2')
              }}</span>
              <p class="mt-0.5 text-highlighted font-medium truncate">
                {{ sentDetails.subject }}
              </p>
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-highlighted mb-1">
              {{ $t('support.messagePreview') }}
            </label>
            <textarea
              :value="sentDetails.body"
              readonly
              rows="6"
              class="form-textarea w-full text-xs font-mono bg-default text-muted select-all"
            />
          </div>

          <div class="flex flex-col sm:flex-row gap-2 pt-2">
            <UButton
              color="primary"
              icon="i-lucide-external-link"
              :label="$t('support.sendWithGmailWeb')"
              class="flex-1 justify-center"
              :to="sentDetails.gmailUrl"
              target="_blank"
            />
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-mail"
              :label="$t('support.openMyEmailApp')"
              class="flex-1 justify-center"
              :to="sentDetails.mailtoUrl"
            />
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-lucide-copy"
              :label="$t('support.copyMessage')"
              @click="copyMessage"
            />
          </div>
        </div>
      </template>

      <template #footer>
        <div class="flex justify-end">
          <UButton
            color="primary"
            variant="solid"
            :label="$t('support.done')"
            @click="handleFinish"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>
