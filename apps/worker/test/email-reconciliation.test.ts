import type { AppEnvironment } from '@internship/config'
import type { Job } from 'bullmq'
import type { Logger } from 'pino'
import { describe, expect, it, vi } from 'vitest'

import {
  EmailProcessor,
  type EmailJob
} from '../src/runtime/email.processor.js'
import type { WorkerModels } from '../src/runtime/models.js'

describe('email worker campaign reconciliation', () => {
  it('reconciles campaign status when a duplicate job finds no claimable delivery', async () => {
    let campaignRevision = 0
    const campaignUpdate = vi.fn(
      (
        filter: { __v: number },
        update: { $set: { status: string }; $inc: { __v: number } }
      ) => {
        if (filter.__v !== campaignRevision) return { matchedCount: 0 }
        campaignRevision += update.$inc.__v
        return { matchedCount: 1 }
      }
    )
    const logger = { error: vi.fn(), info: vi.fn() } as unknown as Logger
    const models = {
      Delivery: {
        findOneAndUpdate: vi.fn().mockResolvedValue(null),
        findById: vi.fn(() => ({
          select: () => ({
            lean: () => Promise.resolve({ campaignId: 'campaign-a' })
          })
        })),
        aggregate: vi.fn().mockResolvedValue([{ _id: 'sent', count: 1 }])
      },
      Campaign: {
        findOneAndUpdate: vi.fn(() => {
          campaignRevision += 1
          const revision = campaignRevision
          return {
            select: () => ({
              lean: () => Promise.resolve({ total: 2, __v: revision })
            })
          }
        }),
        updateOne: campaignUpdate
      }
    } as unknown as WorkerModels
    const processor = new EmailProcessor(
      {
        SMTP_HOST: 'localhost',
        AUTH_JWT_SECRET: 'test-only-signing-secret'
      } as AppEnvironment,
      models,
      logger
    )

    await processor.process({
      name: 'send-delivery',
      data: { deliveryId: 'delivery-a', invitationId: 'invitation-a' }
    } as Job<EmailJob>)

    expect(campaignUpdate).toHaveBeenCalledWith(
      { _id: 'campaign-a', __v: 1 },
      { $set: { status: 'partial' }, $inc: { __v: 1 } }
    )
    expect(logger.error).toHaveBeenCalledWith(
      {
        campaignId: 'campaign-a',
        expectedDeliveries: 2,
        observedDeliveries: 1
      },
      'campaign delivery records do not match expected total'
    )
  })

  it('does not let stale reconciliation overwrite a newer completed status', async () => {
    let campaignStatus = 'queued'
    let campaignRevision = 0
    let releaseStaleCounts!: (
      counts: Array<{ _id: string; count: number }>
    ) => void
    let signalStaleRead!: () => void
    const staleReadStarted = new Promise<void>((resolve) => {
      signalStaleRead = resolve
    })
    const staleCounts = new Promise<Array<{ _id: string; count: number }>>(
      (resolve) => {
        releaseStaleCounts = resolve
      }
    )
    const aggregate = vi
      .fn()
      .mockImplementationOnce(() => {
        signalStaleRead()
        return staleCounts
      })
      .mockResolvedValueOnce([{ _id: 'sent', count: 1 }])
      .mockResolvedValueOnce([{ _id: 'sent', count: 1 }])
    const models = {
      Delivery: {
        findOneAndUpdate: vi.fn().mockResolvedValue(null),
        findById: vi.fn(() => ({
          select: () => ({
            lean: () => Promise.resolve({ campaignId: 'campaign-a' })
          })
        })),
        aggregate
      },
      Campaign: {
        findOneAndUpdate: vi.fn(() => {
          campaignRevision += 1
          const revision = campaignRevision
          return {
            select: () => ({
              lean: () => Promise.resolve({ total: 1, __v: revision })
            })
          }
        }),
        updateOne: vi.fn(
          (
            filter: { __v: number },
            update: {
              $set?: { status?: string }
              $inc: { __v: number }
            }
          ) => {
            if (filter.__v !== campaignRevision) return { matchedCount: 0 }
            if (update.$set?.status) campaignStatus = update.$set.status
            campaignRevision += update.$inc.__v
            return { matchedCount: 1 }
          }
        )
      }
    } as unknown as WorkerModels
    const processor = new EmailProcessor(
      {
        SMTP_HOST: 'localhost',
        AUTH_JWT_SECRET: 'test-only-signing-secret'
      } as AppEnvironment,
      models,
      { error: vi.fn(), info: vi.fn() } as unknown as Logger
    )
    const duplicateJob = {
      name: 'send-delivery',
      data: { deliveryId: 'delivery-a', invitationId: 'invitation-a' }
    } as Job<EmailJob>

    const staleReconciliation = processor.process(duplicateJob)
    await staleReadStarted
    await processor.process(duplicateJob)
    expect(campaignStatus).toBe('completed')

    releaseStaleCounts([{ _id: 'sending', count: 1 }])
    await staleReconciliation

    expect(campaignStatus).toBe('completed')
  })

  it('normalizes raw-email evaluator name to ท่านที่นับถือ and uses Placement period fallback', async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: '<msg-1@test>' })
    const deliveryUpdate = vi.fn().mockResolvedValue({ matchedCount: 1 })
    let campaignRevision = 0
    const models = {
      Delivery: {
        findOneAndUpdate: vi.fn().mockResolvedValue({
          id: 'delivery-1',
          campaignId: 'campaign-1',
          assignmentId: 'assignment-1',
          templateVersionId: 'tmpl-1',
          recipientEmail: 'hr@company.test',
          status: 'sending'
        }),
        updateOne: deliveryUpdate,
        aggregate: vi.fn().mockResolvedValue([{ _id: 'sent', count: 1 }])
      },
      Campaign: {
        findById: vi.fn().mockResolvedValue({
          _id: 'campaign-1',
          type: 'reminder',
          total: 1
        }),
        findOneAndUpdate: vi.fn(() => {
          campaignRevision += 1
          return {
            select: () => ({
              lean: () => Promise.resolve({ total: 1, __v: campaignRevision })
            })
          }
        }),
        updateOne: vi.fn().mockResolvedValue({ matchedCount: 1 })
      },
      Invitation: {
        findById: vi.fn().mockResolvedValue({
          id: 'invitation-1',
          status: 'active',
          assignmentId: 'assignment-1',
          version: 1,
          expiresAt: new Date(Date.now() + 86_400_000)
        })
      },
      EmailVersion: {
        findById: vi.fn().mockResolvedValue({
          status: 'published',
          subject: 'แจ้งประเมิน {{academic_term}}',
          html: '<p>เรียน {{evaluator_name}}</p><p>{{internship_period}} / {{deadline}}</p>',
          text: 'เรียน {{evaluator_name}} | {{academic_term}} | {{internship_period}} | {{deadline}}'
        })
      },
      Assignment: {
        findById: vi.fn().mockResolvedValue({
          id: 'assignment-1',
          status: 'pending',
          studentId: '6631501001',
          evaluatorId: 'evaluator-1',
          placementId: 'placement-1',
          deadlineAt: new Date('2027-05-15T10:00:00.000Z')
        })
      },
      Student: {
        findOne: vi.fn().mockResolvedValue({
          id: 'student-doc-1',
          studentId: '6631501001',
          name: { th: 'นศ. ทดสอบ' },
          semester: 'third',
          academicYear: 2569
        })
      },
      Evaluator: {
        findById: vi.fn().mockResolvedValue({
          email: 'hr@company.test',
          name: { th: 'hr@company.test' }
        })
      },
      Placement: {
        findOne: vi.fn(() => ({
          sort: () => ({
            lean: () =>
              Promise.resolve({
                startsAt: new Date('2027-01-10T00:00:00.000Z'),
                endsAt: new Date('2027-04-30T00:00:00.000Z')
              })
          })
        }))
      },
      SmtpSetting: {
        findOne: vi.fn(() => ({
          lean: () => Promise.resolve(null)
        }))
      }
    } as unknown as WorkerModels
    const processor = new EmailProcessor(
      {
        NODE_ENV: 'development',
        MAIL_DELIVERY_MODE: 'capture',
        SMTP_HOST: 'localhost',
        SMTP_PORT: 1025,
        SMTP_SECURE: false,
        SMTP_FROM: 'no-reply@example.test',
        PUBLIC_WEB_URL: 'https://internship.example.test',
        AUTH_JWT_SECRET: 'test-only-signing-secret',
        INVITATION_TOKEN_PEPPER: 'test-only-pepper'
      } as AppEnvironment,
      models,
      { error: vi.fn(), info: vi.fn() } as unknown as Logger
    )
    vi.spyOn(
      processor as unknown as {
        createTransport: () => { sendMail: typeof sendMail }
      },
      'createTransport'
    ).mockReturnValue({ sendMail })

    await processor.process({
      name: 'send-delivery',
      data: { deliveryId: 'delivery-1', invitationId: 'invitation-1' }
    } as Job<EmailJob>)

    expect(sendMail).toHaveBeenCalledTimes(1)
    const sent = sendMail.mock.calls[0]?.[0] as {
      subject: string
      text: string
      html: string
    }
    expect(sent.subject).toContain('ภาคการศึกษาฤดูร้อน ปีการศึกษา 2569')
    expect(sent.text).toContain('เรียน ท่านที่นับถือ')
    expect(sent.text).not.toContain('hr@company.test')
    expect(sent.text).toContain('ภาคการศึกษาฤดูร้อน ปีการศึกษา 2569')
    expect(sent.text).toMatch(/10 .* 2570 .* 30 .* 2570/)
    expect(sent.text).not.toContain(' | - | ')
    expect(sent.html).toContain('เรียน ท่านที่นับถือ')
  })
})
